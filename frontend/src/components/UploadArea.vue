<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, nextTick } from 'vue'
import Icon from './Icon.vue'
import Friends from './Friends.vue'
import { decodeChat } from '../local'
const publicMode = import.meta.env.MODE === 'public'

const props = defineProps<{busy: boolean; error: string}>()
const draft = defineModel<string>({ required:true })
const fileName = defineModel<string>('fileName',{required:true})
const emit = defineEmits<{ analyze: []; sample: []; change: [] }>()
const input = ref<HTMLInputElement>()
const box = ref<HTMLTextAreaElement>()
const extraBox = ref<HTMLTextAreaElement>()
const adding = ref(false)
const extra = ref('')
const reading = ref(false)
const hint = ref('')
const pasteHelp = ref('')
const dragging = ref(false)
const blocked = computed(() => props.busy || reading.value)
const hasText = computed(() => draft.value.trim().length > 0)
let alive = true
let pasteRequest = 0
const touch = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent)
const wechat = /MicroMessenger/i.test(navigator.userAgent)
const shortcut = /Mac/i.test(navigator.platform) ? '⌘ + V' : 'Ctrl + V'
const manualHint = touch ? '长按下方空框粘贴，或点输入法的「剪贴板」。' : '光标已就位，按 ' + shortcut + ' 即可粘贴。'
const fallback = wechat ? '也可点微信右上角「…」用浏览器打开。' : '内容太长可分段复制或导入 TXT。'
const message = computed(() => props.error || hint.value || pasteHelp.value)
function cancelPaste() {
  pasteRequest++
  adding.value=false
  extra.value=''
  pasteHelp.value=''
  hint.value=''
}
function suspend(event: PageTransitionEvent) {
  if (event.persisted) pasteRequest++
  else cancelPaste()
}
function visibility() {
  if (document.hidden) pasteRequest++
}
onMounted(() => {
  window.addEventListener('paste', pasteOnPage)
  window.addEventListener('pagehide', suspend)
  document.addEventListener('visibilitychange', visibility)
})
onUnmounted(() => {
  alive = false
  window.removeEventListener('paste', pasteOnPage)
  window.removeEventListener('pagehide', suspend)
  document.removeEventListener('visibilitychange', visibility)
})
function clear() {
  draft.value = ''
  edited()
  nextTick(() => box.value?.focus())
}
function edited() {
  cancelPaste()
  fileName.value = ''
  emit('change')
}
async function loadFile(file?: File, pasted=false) {
  dragging.value = false
  if (blocked.value || !file) return
  const ticket=++pasteRequest
  hint.value=''
  reading.value = true
  try {
    if (!/\.(txt|log)$/i.test(file.name) && !(pasted && file.type==='text/plain')) throw new Error('请选 TXT 或 LOG 文本文件。也可以直接粘贴聊天内容。')
    if (file.size > 10 * 1024 * 1024) throw new Error('文件超过 10 MB，分成几个小文件再试试。')
    const text = decodeChat(await file.arrayBuffer())
    if (!text.trim()) throw new Error('这份文件是空的，换一份试试。')
    if (!alive || ticket!==pasteRequest) return
    if (pasted) return await append(text)
    edited()
    draft.value = text
    fileName.value = file.name
    nextTick(() => { if (box.value) box.value.scrollTop = 0 })
  } catch (err) {
    if (!alive || ticket!==pasteRequest) return
    if (!pasted) { edited(); draft.value = '' }
    hint.value = err instanceof Error ? err.message : '没能读取，请重新选一次。'
  } finally {
    reading.value = false
    if (input.value) input.value.value = ''
  }
}
function isInvitation(value:string) {
  if (!publicMode || !/^https?:$/.test(location.protocol)) return false
  const url=location.origin + location.pathname
  if (value.trim() !== url && value.trim() !== url.replace(/\/$/,'')) return false
  pasteRequest++
  pasteHelp.value=''
  hint.value='这是体验链接，请复制聊天文字再粘贴。'
  return true
}
async function append(value:string) {
  if (!value.trim() || isInvitation(value)) return
  edited()
  draft.value = hasText.value ? draft.value.trimEnd() + '\n' + value : value
  await nextTick()
  if (box.value) {
    box.value.setSelectionRange(box.value.value.length,box.value.value.length)
    box.value.scrollTop = box.value.scrollHeight
  }
}
function extraInput(event:Event) {
  pasteRequest++
  hint.value=''
  const field=event.target as HTMLTextAreaElement
  extra.value=field.value
  // Some mobile keyboards deliver an input event without any clipboard data.
  if ((event as InputEvent).inputType==='insertFromPaste') void append(field.value)
}
// Parse rich text in an inert template. Never put clipboard nodes in the page.
function plainText(html:string) {
  if(!html) return ''
  const template=document.createElement('template')
  template.innerHTML=html
  const fragment=template.content
  fragment.querySelectorAll('style,script,noscript,iframe,object,svg,template,head,[hidden],[aria-hidden=true]').forEach(node=>node.remove())
  fragment.querySelectorAll('br').forEach(node=>node.replaceWith('\n'))
  fragment.querySelectorAll('img').forEach(img=>img.replaceWith(img.alt || ''))
  fragment.querySelectorAll('div,p,li,tr,section,article,blockquote,pre').forEach(node=>node.append('\n'))
  return (fragment.textContent || '').replace(/\u00a0/g,' ').replace(/\n{3,}/g,'\n\n').trim()
}
function clipboardText(plain:string, html:string) {
  if (!html || (!touch && plain.trim())) return plain
  const rich=plainText(html)
  if (!plain.trim()) return rich
  // Only recover missing lines from HTML when it starts with the same text.
  const short=plain.replace(/\s+/g,'').replace(/(?:…|\.\.\.)$/,'')
  const full=rich.replace(/\s+/g,'')
  if (short && full.startsWith(short) && (full.length>short.length || (!plain.includes('\n') && rich.includes('\n')))) return rich
  return plain
}
function waitForNativePaste() {
  // Some WebViews hide the clipboard payload but still insert it natively.
  const ticket=++pasteRequest
  setTimeout(()=>{
    if (ticket===pasteRequest && alive) pasteHelp.value='没收到文字。'+manualHint+fallback
  },300)
}
function pasteOnPage(event: ClipboardEvent) {
  if (blocked.value || event.defaultPrevented || document.querySelector('dialog[open]')) return
  const data=event.clipboardData
  if (!data) { if(touch) waitForNativePaste(); return }
  const text=data.getData('text/plain') || data.getData('text')
  const value=clipboardText(text,data.getData('text/html'))
  const field=box.value
  // Some chat apps provide both an image and text for a single copy.
  if (value.trim()) {
    if (isInvitation(value)) { event.preventDefault(); return }
    if (adding.value) {
      event.preventDefault()
      void append(value)
      return
    }
    if (field && event.target===field) {
      // A second batch must not join the last message to the next sender.
      const atEnd=field.selectionStart===field.value.length
      const separate=atEnd && !!field.value.trim() && !/[\r\n]\s*$/.test(field.value) && !/^\s*[\r\n]/.test(value)
      // Preserve normal caret and undo behaviour on ordinary system paste.
      if (!separate && event.isTrusted && value===text && !data.files.length) return
      event.preventDefault()
      field.setRangeText((separate ? '\n' : '')+value,field.selectionStart,field.selectionEnd,'end')
      if (atEnd) field.scrollTop=field.scrollHeight
      draft.value=field.value
      edited()
      return
    }
    event.preventDefault()
    void append(value)
  } else if (data.files.length) {
    event.preventDefault()
    const file = Array.from(data.files).find(f=>/\.(txt|log)$/i.test(f.name) || f.type==='text/plain')
    if (file) void loadFile(file,true)
    else {
      pasteRequest++
      pasteHelp.value=''
      hint.value='只收到了图片。请复制聊天文字，或导入 TXT 文件。'
    }
  } else if (touch) waitForNativePaste()
}
async function readRich(clipboard:Clipboard) {
  const values:string[]=[]
  for(const item of await clipboard.read()) {
    const part=async(type:string)=>{
      if(!item.types.includes(type)) return ''
      try {return await (await item.getType(type)).text()} catch {return ''}
    }
    const text=await part('text/plain')
    const value=clipboardText(text, touch || !text.trim() ? await part('text/html') : '')
    if (value.trim()) values.push(value)
  }
  return values.join('\n')
}
async function paste(manual=false) {
  if (blocked.value) return
  adding.value=touch && hasText.value
  hint.value=''
  emit('change')
  pasteHelp.value=manualHint
  const ticket=++pasteRequest
  function focusField() {
    if (ticket!==pasteRequest || !alive) return
    const field=adding.value ? extraBox.value : box.value
    if (!field) return
    field.focus()
    field.setSelectionRange(field.value.length,field.value.length)
    field.scrollTop=field.scrollHeight
    if (touch) nextTick(() => field.scrollIntoView({block:'center'}))
  }
  // Do not pop a mobile keyboard over the browser's permission prompt.
  if (!touch || manual) {
    if (adding.value) nextTick(focusField)
    else focusField()
  }
  if (manual) return
  const current=()=>pasteRequest===ticket && alive && !blocked.value && !document.querySelector('dialog[open]')
  function unavailable() {
    if (current() && touch) pasteHelp.value=manualHint+fallback
  }
  try {
    const clipboard=navigator.clipboard
    if (!clipboard) return unavailable()
    let value=''
    if (touch && typeof clipboard.read==='function') {
      try { value=await readRich(clipboard) }
      catch(err) { if ((err as Error)?.name==='NotAllowedError') return unavailable() }
    }
    if (!value.trim() && clipboard.readText && current()) value=await clipboard.readText()
    if (!touch && !value.trim() && typeof clipboard.read==='function' && current()) value=await readRich(clipboard)
    if (!current()) return
    if (value.trim()) await append(value)
    else pasteHelp.value='未读到文字，请先复制聊天。'+manualHint
  } catch {
    // The input stays editable even while a permission prompt is pending.
    unavailable()
  }
}
function start() {
  if (blocked.value) return
  if (!hasText.value) {
    box.value?.focus()
    hint.value = '先贴几句聊天吧。没有记录也可以点「试试示例」。'
    return
  }
  emit('analyze')
}
</script>
<template>
  <main class="entry fade" @dragover.prevent="dragging = !blocked" @dragleave.self="dragging=false"
    @drop.prevent="loadFile($event.dataTransfer?.files[0])">
    <div class="intro">
      <div class="intro-text">
        <h1>把聊天记录<br>变成<span>心动曲线<svg viewBox="0 0 224 20" preserveAspectRatio="none" aria-hidden="true"><path d="M5 15 Q115 -3 219 11 Q171 8 145 17" stroke-linecap="round" stroke-linejoin="round" stroke-width="6" stroke="#ffb3a4" fill="none"/></svg></span></h1>
        <p>看看哪句话，让你们的聊天悄悄升温。</p>
      </div>
      <Friends class="friends"/>
    </div>
    <section class="paper input-panel" :class="{dragging}" :aria-busy="blocked">
      <div class="row between">
        <label :for="adding?'next-talk':'talk'" class="section-title"><Icon name="chat"/>{{ adding ? '添加下一段' : '聊天记录' }}</label>
        <button v-if="adding" class="link" @click="cancelPaste">取消</button>
        <button v-else-if="!hasText" class="link sample" :disabled="blocked" @click="emit('sample')"><Icon name="dice"/>试试示例</button>
        <button v-else-if="touch" class="link" :disabled="blocked" @click="paste(true)">手动粘贴下一段</button>
        <span v-else class="small">可以分几次粘贴</span>
      </div>
      <div v-if="touch && message" id="input-state" role="status" class="notice">{{ message }}</div>
      <div class="writing">
        <textarea v-if="adding" id="next-talk" ref="extraBox" :value="extra" @input="extraInput" :readonly="blocked"
          spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" translate="no"
          aria-describedby="input-state" placeholder="长按这里粘贴下一段"></textarea>
        <textarea v-show="!adding" id="talk" ref="box" v-model="draft" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" translate="no"
          :readonly="blocked" @input="edited" @keydown.ctrl.enter.prevent="start"
          @keydown.meta.enter.prevent="start" aria-describedby="input-state"
          :placeholder="dragging ? '松手就能导入' : touch ? '长按这里，选择「粘贴」' : '在这里按 ' + shortcut + ' 粘贴聊天，或拖入 TXT 文件…'"></textarea>
        <div v-if="adding" class="subline row between">已保留 {{ draft.length.toLocaleString() }} 字符</div>
        <div v-else class="subline row between">
          <span class="ellipsis">{{ fileName ? fileName + ' · ' : '' }}{{ hasText ? draft.length.toLocaleString() + ' 字符' : '不用整理格式，几句话也能玩' }}</span>
          <button v-if="draft" class="link" :disabled="blocked" @click="clear"><Icon name="close"/>清空</button>
          <button v-else-if="touch" class="link" :disabled="blocked" @click="paste(true)">手动粘贴</button>
        </div>
      </div>
      <div id="input-state" role="status" v-if="!touch && message" class="notice">{{ message }}</div>
      <button v-if="adding" class="primary wide" :disabled="!extra.trim()" @click="append(extra)">添加到末尾</button>
      <div v-else class="row actions">
        <button class="secondary" :disabled="blocked" @click="paste()"><Icon name="paste"/>{{hasText?'继续粘贴':'一键粘贴'}}</button>
        <input ref="input" class="sr" type="file" accept=".txt,.log,text/plain" tabindex="-1" aria-label="导入聊天记录" :disabled="blocked" @change="loadFile(input?.files?.[0])">
        <button class="secondary" :disabled="blocked" @click="input?.click()"><Icon name="file"/>{{ fileName ? '换个文件' : '导入文件' }}</button>
        <button class="primary" :disabled="blocked" @click="start">{{ reading ? '正在读取…' : busy ? '正在画曲线…' : '生成心动曲线' }}<Icon :name="publicMode ? 'heart' : 'arrow'"/></button>
      </div>
      <div v-if="dragging" class="drop-overlay" @dragleave="dragging=false">松手导入聊天文件</div>
    </section>
    <div class="privacy"><Icon name="shield"/>{{ publicMode ? '免费体验 · 无需登录 · 聊天只在本机处理' : '默认只在本机分析，聊天内容不会上传' }}</div>
  </main>
</template>
<style scoped>
.writing textarea{user-select:text;-webkit-user-select:text;-webkit-touch-callout:default;scroll-margin-top:96px}
</style>
