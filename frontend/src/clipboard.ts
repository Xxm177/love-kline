// WeChat can expose the same selection as a bitmap, an image filename in
// text/plain, and a conversation in text/html. Don't treat the first as final.
const marker = /(?:\[(?:图片|图像|照片|image|photo|picture)\]|【图片】|<image>|<图片>|<media omitted>|\uFFFC)/gi
const hasImageMarker = new RegExp(marker.source,'i')
const imageFile = /^(?:(?:(?:file:\/\/\/|[a-z]:[\\/]|\/).{0,400}|[^\s:：\\/]{1,256})\.(?:jpe?g|png|bmp|gif|webp|heic|avif)(?:\?[^\s]*)?|data:image\/[^,]+,.*)$/i
const stamp = /^(?:[^：:]{1,128}\s+)?\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?\s+\d{1,2}[:：]\d{2}(?:[:：]\d{2})?\s*/
const stampOnly = /^\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?\s+\d{1,2}[:：]\d{2}(?:[:：]\d{2})?$/
const speaker = /^[^：:]{1,128}[：:]\s*/

function attachment(row: string) {
  const text = row.replace(marker, '').trim()
  return !text || imageFile.test(text)
}

export function imageOnly(value: string) {
  if (!value || !(hasImageMarker.test(value) || /data:image\/|\.(?:jpe?g|png|bmp|gif|webp|heic|avif)(?:\?|[\s\u200b\ufeff]|$)/i.test(value))) return false
  const rows = value.replace(/[\u200b\ufeff]/g,'').split(/[\r\n\u2028\u2029]+/).map(s=>s.trim()).filter(Boolean)
  let found = false
  for (let i=0; i<rows.length; i++) {
    const row = rows[i]
    // WeChat can give us only the sender, timestamp and attachment in
    // text/plain, even when the full conversation is also available.
    if (row.length<=128 && !/[：:]/.test(row) && stampOnly.test(rows[i+1] || '')) continue
    const body = row.replace(stamp,'').replace(speaker,'')
    if (!body) continue
    if (!attachment(row) && !attachment(body)) return false
    found = true
  }
  return found
}

// Parse detached markup. Images, scripts and styles never enter the page,
// and local filenames or remote addresses aren't requested or displayed.
function htmlText(html: string) {
  if (!html) return ''
  const template = document.createElement('template')
  template.innerHTML = html
  const fragment = template.content
  fragment.querySelectorAll('style,script,noscript,iframe,object,svg,template,head,[hidden],[aria-hidden=true]').forEach(node => node.remove())
  fragment.querySelectorAll<HTMLElement>('[style]').forEach(node => {
    if (node.style.display === 'none' || node.style.visibility === 'hidden') node.remove()
  })
  fragment.querySelectorAll('br').forEach(node => node.replaceWith('\n'))
  fragment.querySelectorAll('img').forEach(img => {
    const alt = img.alt.trim()
    const label = alt && alt.length <= 48 && !imageFile.test(alt) && !/^(?:(?:file|data|https?):|(?:图片|照片|image|photo|picture)$)/i.test(alt) ? alt : '[图片]'
    img.replaceWith(label)
  })
  fragment.querySelectorAll('td,th').forEach(node => node.append(' '))
  fragment.querySelectorAll('div,p,li,tr,section,article,blockquote,pre').forEach(node => {
    node.prepend('\n')
    node.append('\n')
  })
  return (fragment.textContent || '').replace(/\u00a0/g,' ').split(/\r?\n/)
    .map(line => line.trim()).filter(Boolean).join('\n')
}

function comparable(text: string) {
  return text.replace(marker,'').replace(/[\s\u200b\ufeff]/g,'').replace(/(?:…|\.\.\.)$/,'')
}

function withoutImageNames(text: string) {
  return text.replace(/(\[(?:图片|照片|图像|image|photo|picture)\]|【图片】|\uFFFC)[ \t]*[^\s:：\\/]{1,256}\.(?:png|jpe?g|bmp|gif|webp|heic|avif)(?=\s|$)/gi,'$1')
}

export function clipboardText(plain: string, html: string) {
  return html ? preferFullText(plain, htmlText(html)) : plain
}

// These are alternative representations of a single paste. Don't concatenate
// them, even if one contains only the first or last part of a conversation.
export function preferFullText(plain: string, rich: string) {
  if (!rich || rich===plain) return plain
  if (imageOnly(rich)) return plain.trim() || rich
  if (!plain.trim() || imageOnly(plain)) return rich
  // An unlabelled display name before a photo is ambiguous. Keep it as
  // text on its own, but don't let it hide a full transcript in another format.
  if (/^[^：:\r\n]{1,64}\s+/.test(plain) && !/[\r\n]/.test(plain) && hasImageMarker.test(plain) &&
      attachment(plain.slice(plain.search(hasImageMarker))) && /[\r\n]/.test(rich)) return rich
  const short = comparable(withoutImageNames(plain))
  const full = comparable(withoutImageNames(rich))
  // A partial plain representation can also be the *last* message.
  if (short && full.includes(short) && (full.length > short.length ||
    (!plain.includes('\n') && rich.includes('\n')) ||
    (full === short && rich.replace(marker,'').length < rich.length && plain.replace(marker,'') === plain))) return rich
  // An image filename can interrupt an otherwise matching conversation.
  const lines = plain.split(/[\r\n\u2028\u2029]+/)
  const words = lines.filter(row => row.trim() && !imageOnly(row))
  if (words.length && words.length < lines.length) {
    const remaining = comparable(words.join(''))
    if (full.length > remaining.length && full.includes(remaining)) return rich
  }
  // Some WebViews omit the middle, others insert an ellipsis at the gap.
  // Require *all* visible fragments in order so extra web UI is not preferred
  // just because it is longer than the selected chat.
  if (full.length>short.length && (lines.length>1 || /…|\.\.\./.test(short))) {
    const pieces = words.flatMap(line=>comparable(withoutImageNames(line)).split(/…|\.\.\./)).filter(Boolean)
    let from = 0
    if (pieces.length && pieces.every(piece=>{
      const at=full.indexOf(piece,from)
      from=at+piece.length
      return at>=0
    })) return rich
  }
  return plain
}

export function pastedText(data: DataTransfer) {
  const get = (type: string) => {
    try { return data.getData(type) || '' } catch { return '' }
  }
  const types = Array.from(data.types || [])
  const part = (mime: string) => get(mime) || get(types.find(t => t.toLowerCase().split(';')[0]===mime) || mime)
  return clipboardText(part('text/plain') || get('text') || get('Text'), part('text/html'))
}

// Some desktop WebViews expose a string item alongside a bitmap even when
// getData() returns nothing. Request all available strings during the event.
export async function readStringItems(data: DataTransfer) {
  const items = Array.from(data.items || []).filter(i =>
    i.kind === 'string' && /^text\/(?:html|plain)(;|$)/i.test(i.type))
  const types = items.map(item=>item.type.toLowerCase())
  const parts = await Promise.all(items.map(item=>new Promise<string>(resolve=>{
    const timeout = setTimeout(()=>resolve(''),500)
    try {
      item.getAsString(s=>{ clearTimeout(timeout); resolve(s) })
    } catch { clearTimeout(timeout); resolve('') }
  })))
  const select = (key:string) => parts.filter((_,i)=>types[i].startsWith(key)).join('\n')
  return clipboardText(select('text/plain'),select('text/html'))
}

export async function readClipboard(clipboard: Clipboard) {
  const values: string[] = []
  let image = false
  if (typeof clipboard.read === 'function') {
    try {
      for (const item of await clipboard.read()) {
        image ||= item.types.some(type => type.startsWith('image/'))
        const part = async (mime: string) => {
          const type = item.types.find(t => t.toLowerCase().split(';')[0] === mime)
          if (!type) return ''
          try { return await (await item.getType(type)).text() } catch { return '' }
        }
        const [plain, html] = await Promise.all([part('text/plain'),part('text/html')])
        const value = clipboardText(plain, html)
        if (value.trim()) values.push(value)
      }
    } catch (error) {
      if ((error as Error)?.name === 'NotAllowedError') throw error
    }
  }
  const rich = values.join('\n')
  if (rich && !image && !hasImageMarker.test(rich) && !imageOnly(rich)) return rich
  // WebViews sometimes expose a longer transcript via readText than read.
  if (typeof clipboard.readText === 'function') {
    try {
      const text = await clipboard.readText()
      if (text.trim()) return preferFullText(rich,text)
    } catch (error) {
      if (!image && !rich) throw error
    }
  }
  return rich || (image ? '[图片]' : '')
}
