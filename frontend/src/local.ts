export type Chat = { time: string; sender: string; message: string }
export type Score = { score: number | null; dimension: string; reason: string }
export type Row = Chat & Score

const MAX_MESSAGES = 200_000

export function decodeChat(data: ArrayBuffer): string {
  if (data.byteLength > 10 * 1024 * 1024) {
    throw new Error('文件超过 10 MB，分成几个小文件再试试。')
  }
  const bytes = new Uint8Array(data)
  const encodings = bytes[0] === 0xff && bytes[1] === 0xfe ? ['utf-16le']
    : bytes[0] === 0xfe && bytes[1] === 0xff ? ['utf-16be']
      : ['utf-8', 'gb18030']
  for (const encoding of encodings) {
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(data)
      if (!/[\x00-\x08\x0e-\x1f]/.test(text)) return text
    } catch {
      // Another encoding may still decode all the bytes without replacement.
    }
  }
  throw new Error('读不懂这个文件，请另存为 UTF-8 格式的 TXT，或直接粘贴聊天内容。')
}

const calendar = String.raw`(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2})日?`
const stamp = String.raw`${calendar}\s+(\d{1,2})[:：](\d{2})(?:[:：](\d{2}))?`
const timeFirst = new RegExp(String.raw`^[【\[]?${stamp}(?:[】\]]\s*|\s+)([^：:]{1,128}?)(?:[：:](.*))?$`)
// A copied WeChat forward can flatten the author, date, clock and message
// onto a single line with only a space after the clock.
const nameFirst = new RegExp(String.raw`^([^：:]{1,128}?)\s+${stamp}(?:(?:\s*[：:]|\s+)(.*))?$`)
// Detect broken timestamps before trying the unstructured paste format.
const datedLine = /^(?:[^：:]{1,128}\s)?[【\[]?\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}/
const dayHeading = new RegExp(String.raw`^[-—─_=–]*\s*${calendar}(?:\s*[（(]?(?:星期|周)[一二三四五六日天][）)]?)?\s*[-—─_=–]*$`)
const forwardedTitle = /^(?:以下是[^：:]{0,160}|[^：:]{1,64}(?:和|与|&)[^：:]{1,64}的|微信|QQ)?聊天记录(?:如下)?(?:[，,]请查收)?[：:。.]?$/
const divider = /^[-—─_=–]{3,}$/
const timestampOnly = new RegExp('^' + stamp + '$')
const mediaTag = /(?:\[(?:图片|照片|图像|photo|image|picture)\]|<media omitted>|【图片】|\uFFFC)/i
const mediaFilename = /^(?:(?:\[(?:图片|照片|图像|photo|image|picture)\]|【图片】)\s*)?[^:：\n]{1,256}\.(?:png|jpe?g|gif|webp|bmp|heic|avif)$/i
// WeChat sometimes includes a weekday or a time-of-day word on copied headers.
const datedClock = /^(.*?\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?)\s*(?:(?:星期|周)[一二三四五六日天]\s*)?(凌晨|早上|上午|中午|下午|晚上)\s*(\d{1,2})[:：](\d{2})/
function normalizeClock(line: string) {
  if (!datedLine.test(line) || !/凌晨|早上|上午|中午|下午|晚上/.test(line)) return line
  return line.replace(datedClock, (match, head, period, h, minute) => {
    let hour = Number(h)
    if (hour > 23) return match
    if (hour < 12 && /下午|晚上/.test(period)) hour += 12
    if (hour === 12 && /凌晨|上午/.test(period)) hour = 0
    return head + ' ' + hour + ':' + minute
  })
}

// Delay one physical line so a separate WeChat name and timestamp become
// one header before either can be treated as a message or preamble.
function* chatLines(text: string): Generator<string> {
  let previous: string | undefined
  for (const [raw] of text.matchAll(/[^\r\n\u2028\u2029]*(?:\r\n?|[\n\u2028\u2029]|$)/g)) {
    const line = normalizeClock(raw.replace(/[\u200B\u200E\u200F\uFEFF]/g, '').trim())
    if (previous && /^\d{4}/.test(line) && previous.length <= 129) {
      const sender = previous.replace(/[：:]$/, '').trim()
      if (timestampOnly.test(line) && sender && !/[：:]/.test(sender) &&
          !datedLine.test(sender) && !divider.test(sender) && !forwardedTitle.test(sender)) {
        yield sender + ' ' + line
        previous = undefined
        continue
      }
    }
    if (previous !== undefined) yield previous
    previous = line
  }
  if (previous !== undefined) yield previous
}

function calendarDate(date: string): string {
  const [year, month, day] = date.split(/[-/.年月]/).map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (year < 1 || !month || month > 12 || !day || day > days[month]) return ''
  return [date.slice(0, 4), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
}

function parseHeader(line: string): Chat | null {
  const first = timeFirst.exec(line)
  const second = first ? null : nameFirst.exec(line)
  if (!first && !second) return null
  const [date, hour, minute, seconds] = first ? first.slice(1) : second!.slice(2)
  const sender = (first ? first[5] : second![1]).trim()
  const ymd = calendarDate(date)
  if (!sender || !ymd || +hour > 23 || +minute > 59 || Number(seconds ?? 0) > 59) return null
  const time = ymd + ' ' + hour.padStart(2, '0') + ':' + minute + (seconds ? ':' + seconds : '')
  return { time, sender, message: (first ?? second!)[6]?.trim() ?? '' }
}

function sortableTime({ time }: Chat) {
  return time.length === 16 ? time + ':00' : time
}

// English-language WhatsApp exports put either the clock or the date first.
const numericDate = String.raw`(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.](?:\d{4}|\d{2}))`
const exportClock = String.raw`\d{1,2}:\d{2}(?::\d{2})?(?:\s{0,6}[ap]\.?m\.?)?`
const exportPrefix = String.raw`\[?(?:(${numericDate})\s*,\s*(${exportClock})|(${exportClock})\s*,\s*(${numericDate}))(?:\]\s*(?:[-–—]\s*)?|\s+[-–—]\s+|\s+)`
const exportLine = new RegExp('^' + exportPrefix + '(.*)$', 'i')

function dayFirstExport(text: string): boolean {
  // Resolve 4/5/25 from the first unambiguous local date in this export.
  // With no evidence for either convention, use month/day/year.
  const records = new RegExp('^[\\t \\u200e\\u200f\\ufeff]*' + exportPrefix, 'gim')
  for (const match of text.matchAll(records)) {
    const [a, b] = (match[1] || match[4]).split(/[-/.]/).map(Number)
    if (a > 12 && a <= 31 && b <= 12) return true
    if (a <= 12 && b > 12 && b <= 31) return false
  }
  return false
}

function parseExport(match: RegExpExecArray, dayFirst: boolean): Chat | null {
  const fields = (match[1] || match[4]).split(/[-/.]/)
  let [year, month, day] = fields
  if (year.length !== 4) {
    const [a, b, y] = fields
    year = y.length === 2 ? '20' + y : y
    const isDMY = +a > 12 || (dayFirst && +b <= 12)
    month = isDMY ? b : a
    day = isDMY ? a : b
  }
  const date = calendarDate([year,month,day].join('-'))
  const clockText = match[2] || match[3]
  const [h, m, sec] = clockText.match(/\d+/g)!.map(Number)
  const meridiem = /[ap]/i.test(clockText)
  const senderBody = /^([^:：]{1,128})[:：](?!\/\/)(.*)$/.exec(match[5])
  if (!date || !senderBody?.[1].trim() || m > 59 || sec > 59 || h > 23 ||
      (meridiem && (h < 1 || h > 12))) return null
  return {time:combineTime(date,clockText),sender:senderBody[1].trim(),message:senderBody[2].trim()}
}

// A clock without a date is a separator, not evidence for a particular day.
const clock = String.raw`(?:今天|昨天|前天|星期[一二三四五六日天])?\s{0,6}(?:凌晨|早上|上午|中午|下午|晚上)?\s{0,6}(?:[01]?\d|2[0-3])[:：][0-5]\d(?::[0-5]\d)?(?:\s{0,6}[ap]\.?m\.?)?`
const clockPrefix = new RegExp(String.raw`^(?:[【\[]${clock}[】\]]|${clock}(?:\s+|$))`, 'i')
const nameClock = new RegExp(String.raw`^([^：:]{1,64}?)(?:\s|[：:])(${clock})(?:[：:](.*))?$`, 'i')

function combineTime(day: string, clockText: string): string {
  if (!day || !clockText) return ''
  const parts = /(\d{1,2})[:：](\d{2})(:\d{2})?/.exec(clockText)
  if (!parts) return ''
  let hour = +parts[1]
  if (hour < 12 && /下午|晚上|p\.?m/i.test(clockText)) hour += 12
  if (hour === 12 && /凌晨|上午|a\.?m/i.test(clockText)) hour = 0
  return day + ' ' + String(hour).padStart(2, '0') + ':' + parts[2] + (parts[3] ?? '')
}

function parsePasteLine(line: string, day: string): Chat | null {
  const prefix = clockPrefix.exec(line)?.[0] ?? ''
  const content = line.slice(prefix.length).trim()
  if (!content) return null
  const header = nameClock.exec(content)
  if (header) return { time: combineTime(day, header[2]), sender: header[1].trim(), message: header[3]?.trim() ?? '' }
  const time = combineTime(day, prefix)
  const inline = /^([^：:]{1,64})[：:](?!\/\/)(.*)$/.exec(content)
  if (inline && !/^\d{1,2}$/.test(inline[1])) {
    return { time, sender: inline[1].trim(), message: inline[2].trim() }
  }
  return { time, sender: '', message: content }
}

export function parseChat(text: string): { messages: Chat[]; skipped: number; undated: boolean } {
  const messages: Chat[] = []
  let skipped = 0
  let exportMode = false
  let forwarded = false
  let invalidSection = false
  const includesImages = mediaTag.test(text)
  let dayFirst: boolean | undefined
  let day = ''
  let pending: Chat | null = null
  const parts: string[] = []

  function add(row: Chat) {
    if (messages.length >= MAX_MESSAGES) throw new Error('一次最多看 20 万条消息，请分段导入。')
    messages.push(row)
  }
  function finishBody() {
    if (!pending) return
    if (parts.length) add({ ...pending, message: parts.join('\n') })
    else skipped++
    pending = null
    parts.length = 0
  }

  for (const line of chatLines(text)) {
    if (!line || divider.test(line)) {
      finishBody()
      continue
    }
    if (forwardedTitle.test(line)) {
      finishBody()
      if (line === '聊天记录') skipped++
      day = ''
      forwarded = true
      invalidSection = false
      exportMode = false
      continue
    }
    const heading = dayHeading.exec(line)
    const exported = exportLine.exec(line)
    if (heading) {
      finishBody()
      day = calendarDate(heading[1])
      forwarded = true
      // A malformed heading must not borrow the previous section's date.
      exportMode = !day
      invalidSection = !day
      if (!day) skipped++
    } else if (exported || (datedLine.test(line) && !mediaFilename.test(line))) {
      let entry = exported ? parseExport(exported, dayFirst ??= dayFirstExport(text)) : parseHeader(line)
      // Some mobile keyboards collapse even the outer line breaks.
      for (let depth = 0; depth < 4 && entry && datedLine.test(entry.message); depth++) {
        if (!nameFirst.test(entry.message)) break
        const inner = parseHeader(entry.message)
        if (!inner?.message) break
        entry = inner
      }
      // In a forwarded thread the outer author and forwarding time may
      // immediately precede the original header. Only score the original.
      if (entry && pending && !parts.length) pending = null
      finishBody()
      if (!exportMode && !forwarded && !includesImages && !messages.some(row => row.sender)) {
        // Keep labelled messages around a dated export or an image attachment.
        skipped += messages.length
        messages.length = 0
      }
      exportMode = true
      invalidSection = !entry
      day = ''
      if (!entry) skipped++
      else if (entry.message && timeFirst.test(line)) add(entry)
      else {
        pending = entry
        if (entry.message) parts.push(entry.message)
      }
    } else if (invalidSection && (nameClock.test(line) || clockPrefix.test(line) || !/^[^：:]{1,64}[：:](?!\/\/)\s*\S/.test(line))) {
      skipped++
    } else if (pending && exportMode && !parts.length) {
      // The first line below a dated header is the message, even when it
      // contains a colon (for example a URL or "Dinner: 7 pm").
      parts.push(line)
    } else {
      // A fresh, explicitly labeled paste can follow a damaged date header.
      // Don't discard the rest of the conversation or reuse the invalid date.
      if (invalidSection) {
        invalidSection = false
        exportMode = false
      }
      const entry = parsePasteLine(line, day)
      if (!entry) {
        if (parts.length) finishBody()
      } else if (pending && !entry.sender && (!parts.length ||
          (!mediaTag.test(line) && !mediaTag.test(parts[0]) && !clockPrefix.test(line)))) {
        parts.push(entry.message)
      } else if (exportMode && !pending && !entry.sender && !includesImages) {
        skipped++
      } else {
        finishBody()
        if (entry.message) add(entry)
        else pending = entry
      }
    }
  }
  finishBody()
  const undated = messages.length ? messages.some(row => !row.time) : !exportMode
  if (undated) {
    // Keep mixed pastes in source order. A made-up time would reorder the AI request.
    for (const row of messages) row.time = ''
  } else {
    messages.sort((a, b) => {
      const left = sortableTime(a)
      const right = sortableTime(b)
      return left < right ? -1 : left > right ? 1 : 0
    })
  }
  return { messages, skipped, undated }
}

// First matching cue wins. Avoid inflating a score for repeated words or emoji.
type Cue = [pattern: RegExp, score: number, dimension: string, reason: string]
const cues: Cue[] = [
  [/不想你(?:担心|难过|着急|失望|生气|太累)|别担心|别害怕|我陪着你/, 3, '支持', '想让对方安心'],
  [/\b(?:let'?s break up|i (?:want to|wanna) break up|we(?:'re| are) (?:over|done)|never (?:want to |wanna )?see you again|go to hell|fuck (?:off|you))\b/, -5, '冲突', '有强烈的拒绝或攻击用语'],
  [/\b(?:hate (?:you|u)|shut up|can'?t stand you|(?:i'?m|i am|you make me) (?:so |really )?(?:angry|mad|furious|upset)|you (?:hurt me|lied to me|never listen|always ignore me)|sick of you)\b/, -3, '冲突', '听起来有些生气或埋怨'],
  [/\b(?:(?:don'?t|do not|no longer|never) (?:really )?(?:love|like|miss|care about|want|loved|liked|missed) (?:you|u)|leave me alone|stop (?:texting|calling|contacting) me|(?:don'?t|do not) (?:contact|call|text) me|(?:don'?t|do not) (?:want to|wanna) (?:talk to|see) you)\b/, -4, '冷漠', '有疏远或拒绝交流的表达'],
  [/\b(?:i (?:don'?t|do not) care|not interested|whatever you say)\b|^whatever[!?.…]*$/, -2, '冷漠', '像是要结束话题'],
  [/分手吧|我们分手|再也不想见|滚开|滚蛋|去死|^滚[！!。]*$/, -5, '冲突', '有强烈的拒绝或攻击用语'],
  [/讨厌你|恨你|你有病|你烦不烦|烦死你|你怎么总是|你根本不|你从来不|受够你|我生你气|我生气了|你太过分|你闭嘴|😡|🤬/, -3, '冲突', '听起来有些生气或埋怨'],
  [/(?:不再|不太|不|没那么|从没)(?:爱你|喜欢你|在乎你|想理你)|别再联系|别来烦我|不要联系|别理我|懒得理你|不想跟你说/, -4, '冷漠', '有疏远或拒绝交流的表达'],
  [/关我什么事|关你什么事|随便你|随你便|你爱咋|不关我事|无所谓了|不想聊了|^呵呵[。！!]*$/, -2, '冷漠', '像是要结束话题'],
  [/我爱你|最爱你|爱你一辈子|好喜欢你|\b(?:(?:love|luv|adore) (?:you|u|ya)|i'?m in love with you|ily|ilysm)\b/, 5, '亲密', '直接说出了爱意'],
  [/\b(?:miss(?:ing|ed)? (?:you|u|ya)|(?:i|i really) like you|thinking (?:of|about) you|(?:want to|wanna|can'?t wait to) (?:see|hug|kiss|hold) you|wish you were here|you mean (?:a lot|the world) to me|my love|sweetheart|babe|hugs?|xoxo)\b/, 4, '亲密', '有想念或亲昵的表达'],
  [/喜欢你|爱你|好想你|想死你了|想你啦|想你了|想你[呀哦啊！!。~～]|想你$|想见你|亲亲|抱抱|贴贴|么么|亲爱的|宝贝|想抱你|想和你在一起|💗|💕|💖|❤|🥰|😘|🫂/, 4, '亲密', '有想念或亲昵的表达'],
  [/\b(?:i promise|i(?:'ll| will) (?:always be there|be there for you|pick you up)|it'?s a date|pinky promise)\b/, 3, '承诺', '说到了一个约定'],
  [/我保证|我答应|说好了|一言为定|拉钩|拉勾|一定会去|一定陪你|一直陪你|我会一直|我去接你|我们约好/, 3, '承诺', '说到了一个约定'],
  [/\b(?:you(?:'ve)? got this|you can do (?:this|it)|i believe in you|i(?:'m| am) (?:here|there) for you|i(?:'ve)? got your back|i(?:'ll| will| can) help(?: you)?|i support you|cheer up|good luck|don'?t (?:give up|worry)|take your time)\b/, 3, '支持', '听起来在鼓励或提供帮助'],
  [/有我在|我在呢|我陪你|我来帮|我帮你|我支持你|我相信你|你可以的|你一定行|你能行|加油|我挺你|你还有我|慢慢来|💪/, 3, '支持', '听起来在鼓励或提供帮助'],
  [/\b(?:i understand|i hear you|i(?:'m| am) listening|i get it|i was wrong|my bad|sorry|i apologize|no worries|it'?s (?:okay|ok|alright))\b/, 2, '理解', '有体谅、安慰或道歉的表达'],
  [/我懂你|我能理解|我理解你|我明白你的|我在听|能体会|是我不好|我错了|对不起|抱歉|没关系|没事的|不怪你|辛苦了/, 2, '理解', '有体谅、安慰或道歉的表达'],
  [/\b(?:thank (?:you|u)|thanks|proud of you|you(?:'re| are| look) (?:so |really |very )?(?:beautiful|cute|sweet|great|gorgeous|amazing|adorable|awesome|kind|wonderful|the best)|(?:good|great|nice) job|well done|i appreciate you|you did (?:great|it))\b/, 3, '赞美', '有夸奖或感谢的话'],
  [/你真好|有你真好|你好棒|好厉害|真厉害|太厉害|你很棒|你最棒|真棒|太棒|好棒|好看|漂亮|好可爱|太可爱|真可爱|好帅|好美|太牛了|谢谢你|多亏你|厉害了|👍/, 3, '赞美', '有夸奖或感谢的话'],
  [/(?:你先|你要|记得|要不|要不要|好好|的话)(?:休息|午休|歇一会)|好些了?吗|还疼吗/, 2, '关心', '在询问对方的状态或提醒休息'],
  [/\b(?:are you (?:ok(?:ay)?|alright|all right|home safe|feeling better)|how are you(?: feeling)?|did you (?:eat|sleep well|get home(?: safe(?:ly)?)?)|have you (?:eaten|had (?:dinner|lunch|breakfast))|take care|stay safe|drive safe(?:ly)?|get some rest|sleep well|(?:text|call|message) me when you (?:get|arrive) home)\b/, 3, '关心', '在意对方的状态或安全'],
  [/吃饭了吗|吃了吗|吃了没|吃饭没|记得吃|好好吃饭|照顾好|多喝水|多喝热水|早点睡|早点休息|别熬夜|注意安全|到家了?吗|到家了?没|到家说|路上小心|记得带伞|别着凉|多穿点|还好吗|好点了?吗|累不累|担心你|心疼你|摸摸头|辛苦啦/, 3, '关心', '注意到了对方的日常或感受'],
  [/哈{2,}|嘿嘿|嘻嘻|笑死|笑哭|好好笑|逗你|笑疯了|🤣|😂|😆|\[捂脸\]|\[偷笑\]|\b(?:(?:ha){2,}h?|lol+|lmao|rofl|so funny|you crack me up)\b/, 2, '幽默', '有笑声或打趣的语气'],
  [/\b(?:good ?(?:morning|night|afternoon|evening)|sweet dreams|happy (?:birthday|new year)|have a (?:great|good|nice) day)\b/, 1, '关心', '有一句问候或祝福'],
  [/\b(?:let's (?:go|meet|hang out|have|grab|watch)|wanna (?:go|hang out|meet)|would you like to|guess what|i saw|look at this|check this out)\b/, 1, '分享', '提到了日常见闻或邀请'],
  [/早安|晚安|早上好|好梦|午安|晚上好|睡个好觉|节日快乐|生日快乐|新年快乐|^早[呀啊～~！!]*$/, 1, '关心', '有一句问候或祝福'],
  [/分享|给你看|发给你看|你猜|我跟你说|我和你说|告诉你|我今天|我刚刚|我刚才|我发现|我看到|我拍了|一起去|一起吃|一起看|要不要一起|我们去|咱们去/, 1, '分享', '提到了日常见闻或邀请'],
]

function interpret(message: string): Score {
  // Only normalize the matching copy. Details and exports retain the original.
  if (mediaFilename.test(message)) return { score: 0, dimension: '中性', reason: '图片文件名，不判断语气' }
  message = message.replace(/(?:https?:\/\/|www\.)\S+/gi,' ').replace(/[’‘ʼ]/g,"'").toLowerCase().replace(/\s+/g,' ')
  for (const [pattern, score, dimension, reason] of cues) {
    const match = pattern.exec(message)
    if (!match) continue
    const before = message.slice(Math.max(0, match.index - 24), match.index)
    if (/(?:不|从不|没|没有|并非|不是|别|不要|不再|不想|不太|不怎么|不喜欢|不觉得|算不上|不算|不能|不够|不许|不愿|不敢|不像|不愿意|别说|别再|没那么|不是真的|\b(?:not|never|don'?t|didn'?t|can'?t|isn'?t|won'?t)(?: really| actually)?)\s*$/.test(before)) {
      return { score: 0, dimension: '中性', reason: '有否定语气，需要联系上下文' }
    }
    return { score, dimension, reason }
  }
  return { score: 0, dimension: '中性', reason: '没读到明显的语气线索' }
}

export function scoreLocal(messages: Chat[]): Row[] {
  return messages.map(message => ({ ...message, ...interpret(message.message) }))
}

/** Best effort only. Sender aliases and review of the actual payload belong in the UI. */
export function maskText(text: string): string {
  return text
    .replace(/(?:https?:\/\/|www\.)[^\s，。！；]+/gi, '[链接]')
    .replace(/[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,253}\.[a-z]{2,63}/gi, '[邮箱]')
    .replace(/(?:微信号?|微[信X]|weixin|wx|vx|QQ)(?:号|id)?[ \t：:是为]*[a-z0-9_-]{4,}|wxid_[a-z0-9_-]+/gi, '[账号]')
    .replace(/@[^\s，。！？、]{1,64}/g, '[昵称]')
    .replace(/\d{17}[\dXx]/g, '[证件号]')
    .replace(/(?:\+?86[ -]?)?1[3-9]\d(?:[ -]?\d){8}|0\d{2,3}[ -]?\d{7,8}/g, '[电话]')
    .replace(/\d(?:[ -]?\d){6,}/g, '[号码]')
    .replace(/(?:地址|寄到|住在|我家在|收货地|送到)[^\n\r。！？]*/g, '[地址]')
    .replace(/[\u4e00-\u9fff\da-z]{1,40}(?:路|街道?|巷|弄|小区|大道|村|胡同) *\d{1,6}[^\n\r。！？]*/gi, '[地址]')
}
