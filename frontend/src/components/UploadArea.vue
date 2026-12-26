<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, nextTick } from 'vue'
import Icon from './Icon.vue'
import Friends from './Friends.vue'
import { decodeChat } from '../local'
import { imageOnly, pastedText, preferFullText, readClipboard, readStringItems } from '../clipboard'
import { en, t, translate } from '../i18n'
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
const dragging = ref(false)
const blocked = computed(() => props.busy || reading.value)
const hasText = computed(() => draft.value.trim().length > 0)
let alive = true
let pasteRequest = 0
const mobile = /Android|iPhone|iPod|iPad|Mobile/i.test(navigator.userAgent)
  || (/Mac/i.test(navigator.platform) && navigator.maxTouchPoints>1)
const touch = mobile || matchMedia('(pointer: coarse)').matches
const wechat = /MicroMessenger/i.test(navigator.userAgent)
const shortcut = /Mac/i.test(navigator.platform) ? '⌘ + V' : 'Ctrl + V'
const copy = computed(()=>{
  const manual = touch
    ? t('长按下方空框粘贴，或点输入法的「剪贴板」。','Press and hold the box to paste, or use your keyboard’s clipboard.')
    : t('光标已就位，按 ' + shortcut + ' 即可粘贴。','Press ' + shortcut + ' to paste here.')
  const fallback = wechat
    ? t('也可点微信右上角「…」用浏览器打开。',' In WeChat, tap “…” and open in your browser.')
    : t('内容太长可分段复制或导入 TXT。',' You can also paste in parts or import a TXT file.')
  return {
    manual,
    unavailable:manual+fallback,
    missing:t('没收到文字。','No text received. ')+manual,
    checking:t('正在查找聊天文字…','Looking for chat text…'),
    image:t('浏览器只收到了图片或图片标记。请打开聊天记录，分段复制文字，或导入 TXT 文件。','Only an image or a photo marker came through. Open the chat and copy the text in parts, or import a TXT file.'),
    invite:t('这是体验链接，请复制聊天文字再粘贴。','That’s the site link. Copy some messages and paste them here.'),
    empty:t('先贴几句聊天吧。没有记录也可以点「试试示例」。','Paste a few messages or try a sample chat.'),
    type:t('请选 TXT 或 LOG 文本文件。也可以直接粘贴聊天内容。','Choose a TXT or LOG file, or paste your chat here.'),
    blank:t('这份文件是空的，换一份试试。','The file is empty. Choose another one.'),
    failed:t('没能读取，请重新选一次。','Couldn’t read this file. Try again.'),
    large:translate('文件超过 10 MB，分成几个小文件再试试。'),
    encoding:translate('读不懂这个文件，请另存为 UTF-8 格式的 TXT，或直接粘贴聊天内容。')
  }
})
const hint = ref<keyof typeof copy.value | ''>('')
const message = computed(() => hint.value ? copy.value[hint.value] : translate(props.error))
const lengthLabel = computed(()=>draft.value.length.toLocaleString())
function showEnd() {
  const field=box.value
  if (!field) return
  field.setSelectionRange(field.value.length,field.value.length)
  field.scrollTop=field.scrollHeight
}
function current(ticket:number) {
  return alive && !blocked.value && pasteRequest===ticket && !document.querySelector('dialog[open]')
}
function cancelPaste() {
  pasteRequest++
  nativeSelection=undefined
  opaque=undefined
  adding.value=false
  extra.value=''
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
    if (!/\.(txt|log)$/i.test(file.name) && !(pasted && file.type==='text/plain')) { hint.value='type'; return }
    if (file.size > 10 * 1024 * 1024) { hint.value='large'; return }
    const bytes = await file.arrayBuffer()
    if (!alive || ticket!==pasteRequest) return
    let text
    try { text = decodeChat(bytes) } catch { hint.value='encoding'; return }
    if (!text.trim()) { hint.value='blank'; return }
    if (pasted) return await append(text)
    edited()
    draft.value = text
    fileName.value = file.name
    nextTick(() => { if (box.value) box.value.scrollTop = 0 })
  } catch {
    // A failed import must never erase chat already pasted in the box.
    if (alive && ticket===pasteRequest) hint.value='failed'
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
  hint.value='invite'
  return true
}
async function append(value:string) {
  if (!value.trim() || isInvitation(value)) return
  if (imageOnly(value)) { hint.value='image'; return }
  edited()
  draft.value = hasText.value ? draft.value.trimEnd() + '\n' + value : value
  await nextTick()
  showEnd()
}
// A WebView or keyboard can omit clipboardData entirely. Compare what the
// input event offered with what actually appeared at the selection.
let nativeSelection: {field: HTMLTextAreaElement; start:number; end:number; text:string; value:string} | undefined
let opaque: {ticket:number; items:Promise<string>} | undefined
function beforeInput(event:Event) {
  nativeSelection=undefined
  const e=event as InputEvent
  if (!touch || e.inputType!=='insertFromPaste') return
  const field=e.target as HTMLTextAreaElement
  const text=e.dataTransfer ? preferFullText(e.data || '',pastedText(e.dataTransfer)) : e.data || ''
  nativeSelection={field,start:field.selectionStart,end:field.selectionEnd,text,value:field.value}
}
function onInput(event:Event) {
  const field=event.target as HTMLTextAreaElement
  const e=event as InputEvent
  const previous=nativeSelection
  const items=opaque?.ticket===pasteRequest && e.inputType==='insertFromPaste' ? opaque.items : undefined
  nativeSelection=undefined
  opaque=undefined
  let receipt=e.data || field.value
  if (previous?.field===field && e.inputType==='insertFromPaste') {
    const {value,start,end,text}=previous
    const prefix=value.slice(0,start), suffix=value.slice(end)
    if (field.value.startsWith(prefix) && field.value.endsWith(suffix)) {
      const inserted=field.value.slice(start,field.value.length-suffix.length)
      const complete=preferFullText(inserted,preferFullText(text,e.data || ''))
      receipt=complete
      if ((!items && imageOnly(complete)) || isInvitation(complete)) {
        field.value=value
        field.setSelectionRange(start,end)
        if (imageOnly(complete)) hint.value='image'
        return
      }
      const newline=start===value.length && value.trim() && !/[\r\n]\s*$/.test(value) && !/^\s*[\r\n]/.test(complete)
      if (complete && (complete!==inserted || newline)) {
        field.setRangeText((newline?'\n':'')+complete,start,field.value.length-suffix.length,'end')
      }
    }
  }
  if (field===box.value) {
    draft.value=field.value
    edited()
    if (imageOnly(field.value)) hint.value='image'
    if (items) void completePaste(pasteRequest,receipt,field.selectionEnd,items)
    return
  }
  pasteRequest++
  hint.value=''
  extra.value=field.value
  // Keyboards can send several insertText/composition events. Keep that box
  // open for confirmation instead of losing the rest after its first event.
  if (e.inputType==='insertFromPaste' && !e.isComposing) {
    if (items && imageOnly(field.value)) {
      const ticket=pasteRequest
      items.then(text=>{if (current(ticket)) void append(text || field.value)})
    } else {
      void append(field.value)
      if (items) void completePaste(pasteRequest,receipt,-1,items)
    }
  }
}
async function recoverText(ticket: number, items: Promise<string>, image: boolean, trusted: boolean) {
  const fromEvent = await items
  if (opaque?.ticket===ticket) opaque=undefined
  if (!current(ticket)) return
  if (fromEvent.trim() && !imageOnly(fromEvent)) return append(fromEvent)
  if (trusted && image) {
    try {
      const recovered = navigator.clipboard ? await readClipboard(navigator.clipboard) : ''
      if (!current(ticket)) return
      if (recovered.trim() && !imageOnly(recovered)) return append(recovered)
    } catch { /* The user can still paste manually. */ }
  }
  if (current(ticket)) hint.value = image || imageOnly(fromEvent) ? 'image' : 'missing'
}
function waitForNativePaste() {
  // Some WebViews hide the clipboard payload but still insert it natively.
  const ticket=++pasteRequest
  setTimeout(()=>{
    if (current(ticket)) hint.value='missing'
  },300)
}
// Some clients return just the first part from getData(), then the full
// selection via getAsString(). Only replace our own insertion while untouched.
async function completePaste(ticket:number, text:string, end:number, items:Promise<string>) {
  const option=await items
  if (!current(ticket)) return
  const full=preferFullText(text,option)
  if (full===text || isInvitation(full)) return
  await nextTick()
  const field=box.value
  if (!current(ticket) || !field) return
  const part=text.replace(/\r\n?/g,'\n')
  const to=end<0 ? field.value.length : end
  if (field.value.slice(to-part.length,to)!==part) return
  field.setRangeText(full,to-part.length,to,'end')
  draft.value=field.value
  hint.value=''
  if (end<0 || field.selectionEnd===field.value.length) showEnd()
}
function pasteOnPage(event: ClipboardEvent) {
  if (blocked.value || event.defaultPrevented || document.querySelector('dialog[open]')) return
  const data=event.clipboardData
  if (!data) { waitForNativePaste(); return }
  const value=pastedText(data)
  const field=box.value
  const files=Array.from(data.files || [])
  const onlyImage=imageOnly(value)
  const strings=Array.from(data.items||[]).some(item=>item.kind==='string')
  if (onlyImage || (!value.trim() && (files.length || strings))) {
    // Leave an opaque native paste enabled when no payload was supplied.
    if (onlyImage || files.length) event.preventDefault()
    const file=files.find(f=>/\.(txt|log)$/i.test(f.name) || f.type==='text/plain')
    if (file) { void loadFile(file,true); return }
    hint.value='checking'
    const ticket=++pasteRequest
    const items=readStringItems(data)
    const image=onlyImage || files.length>0
    if (!image) opaque={ticket,items}
    // Some clients give Ctrl+V a bitmap but make the original text
    // available to the asynchronous clipboard API on the same gesture.
    void recoverText(ticket,items,image,event.isTrusted)
    return
  }
  // Some chat apps provide both an image and text for a single copy.
  if (value.trim()) {
    if (isInvitation(value)) { event.preventDefault(); return }
    const items=strings && (touch || files.length || /…|\.\.\./.test(value)) ? readStringItems(data) : null
    if (!adding.value && field && event.target===field) {
      // A second batch must not join the last message to the next sender.
      const atEnd=field.selectionStart===field.value.length
      const separate=atEnd && !!field.value.trim() && !/[\r\n]\s*$/.test(field.value) && !/^\s*[\r\n]/.test(value)
      // Preserve normal caret and undo behaviour on ordinary system paste.
      if (!touch && !items && !separate && event.isTrusted && !files.length && value===data.getData('text/plain')) return
      event.preventDefault()
      field.setRangeText((separate ? '\n' : '')+value,field.selectionStart,field.selectionEnd,'end')
      if (atEnd) field.scrollTop=field.scrollHeight
      draft.value=field.value
      edited()
      if (items) void completePaste(pasteRequest,value,atEnd?-1:field.selectionEnd,items)
      return
    }
    event.preventDefault()
    void append(adding.value && extra.value.trim() ? extra.value.trimEnd()+'\n'+value : value)
    if (items) void completePaste(pasteRequest,value,-1,items)
  } else waitForNativePaste()
}
async function paste(manual=false) {
  if (blocked.value) return
  adding.value=touch && hasText.value
  hint.value='manual'
  emit('change')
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
  function unavailable() {
    if (current(ticket)) hint.value='unavailable'
  }
  try {
    const clipboard=navigator.clipboard
    if (!clipboard) return unavailable()
    const value=await readClipboard(clipboard)
    if (!current(ticket)) return
    if (imageOnly(value)) hint.value='image'
    else if (value.trim()) await append(value)
    else hint.value='missing'
  } catch {
    // The input stays editable even while a permission prompt is pending.
    unavailable()
  }
}
function start() {
  if (blocked.value) return
  if (!hasText.value) {
    box.value?.focus()
    if (hint.value!=='image') hint.value = 'empty'
    return
  }
  if (imageOnly(draft.value)) { hint.value='image'; return }
  hint.value=''
  emit('analyze')
}
</script>
<template>
  <main class="entry fade" :class="{english: en}" @dragover.prevent="dragging = !blocked" @dragleave.self="dragging=false"
    @drop.prevent="loadFile($event.dataTransfer?.files[0])">
    <div class="intro">
      <div class="intro-text">
        <h1>{{ t('把聊天记录','Your chats,') }}<br>{{ t('变成','') }}<span>{{ t('心动曲线','one curve.') }}<svg viewBox="0 0 224 20" preserveAspectRatio="none" aria-hidden="true"><path d="M5 15 Q115 -3 219 11 Q171 8 145 17" stroke-linecap="round" stroke-linejoin="round" stroke-width="6" stroke="#ffb3a4" fill="none"/></svg></span></h1>
        <p>{{ t('看看哪句话，让你们的聊天悄悄升温。','Find the words that brought you closer.') }}</p>
      </div>
      <Friends class="friends"/>
    </div>
    <section class="paper input-panel" :class="{dragging}" :aria-busy="blocked">
      <div class="row between">
        <label :for="adding?'next-talk':'talk'" class="section-title"><Icon name="chat"/>{{ adding ? t('添加下一段','Next part') : t('聊天记录','Your chat') }}</label>
        <button v-if="adding" class="link" @click="cancelPaste">{{ t('取消','Cancel') }}</button>
        <button v-else-if="!hasText" class="link sample" :disabled="blocked" @click="emit('sample')"><Icon name="dice"/>{{ t('试试示例','Try a sample') }}</button>
        <button v-else-if="touch" class="link" :disabled="blocked" @click="paste(true)">{{ t('手动粘贴下一段','Paste next part') }}</button>
        <span v-else class="small">{{ t('可以分几次粘贴','You can paste in parts') }}</span>
      </div>
      <p v-if="mobile" class="mobile-note" id="mobile-note">
        {{ t('手机粘贴含图片的聊天记录时，可能识别不全。','On phones, pasting chats with photos can leave out messages. ') }}
        {{ hasText ? t('请核对末尾，缺少的部分可分段补上。','Check the end and paste any missing parts separately.') : t('建议用电脑打开，或导入 TXT 文件。','Try a computer or import a TXT file.') }}
      </p>
      <div v-if="touch && message" id="input-state" role="status" class="notice">{{ message }}</div>
      <div class="writing">
        <textarea v-if="adding" id="next-talk" ref="extraBox" :value="extra" @beforeinput="beforeInput" @input="onInput" :readonly="blocked"
          spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" translate="no"
          aria-describedby="mobile-note input-state" :placeholder="t('长按这里粘贴下一段','Press and hold to paste the next part')"></textarea>
        <textarea v-show="!adding" id="talk" ref="box" :value="draft" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" translate="no"
          :readonly="blocked" @beforeinput="beforeInput" @input="onInput" @keydown.ctrl.enter.prevent="start"
          @keydown.meta.enter.prevent="start" aria-describedby="mobile-note input-state"
          :placeholder="dragging ? t('松手就能导入','Drop to import') : touch ? t('长按这里粘贴，中英文都可以','Press and hold to paste a chat in English or Chinese') : t('按 ' + shortcut + ' 粘贴中英文聊天，或拖入 TXT 文件…','Press ' + shortcut + ' to paste an English or Chinese chat, or drop a TXT file…')"></textarea>
        <div v-if="adding" class="subline row between">{{ t('已保留 ' + lengthLabel + ' 字符',lengthLabel + ' characters kept') }}</div>
        <div v-else class="subline row between">
          <span class="ellipsis">{{ fileName ? fileName + ' · ' : '' }}{{ hasText ? lengthLabel + t(' 字符',' characters') : t('不用整理格式，几句话也能玩','A few lines will do') }}</span>
          <button v-if="touch && hasText" class="link check-end" :disabled="blocked" @click="showEnd">{{ t('核对末尾','Check end') }}</button>
          <button v-if="draft" class="link" :disabled="blocked" @click="clear"><Icon name="close"/>{{ t('清空','Clear') }}</button>
          <button v-else-if="touch" class="link" :disabled="blocked" @click="paste(true)">{{ t('手动粘贴','Paste manually') }}</button>
        </div>
      </div>
      <div id="input-state" role="status" v-if="!touch && message" class="notice">{{ message }}</div>
      <button v-if="adding" class="primary wide" :disabled="!extra.trim() || blocked" @click="append(extra)">{{ t('添加到末尾','Add to chat') }}</button>
      <div v-else class="row actions">
        <button class="secondary" :disabled="blocked" @click="paste()"><Icon name="paste"/>{{ hasText?t('继续粘贴','Paste more'):t('一键粘贴','Paste') }}</button>
        <input ref="input" class="sr" type="file" accept=".txt,.log,text/plain" tabindex="-1" :aria-label="t('导入聊天记录','Import chat')" :disabled="blocked" @change="loadFile(input?.files?.[0])">
        <button class="secondary" :disabled="blocked" @click="input?.click()"><Icon name="file"/>{{ fileName ? t('换个文件','Replace file') : t('导入文件','Import file') }}</button>
        <button class="primary" :disabled="blocked" @click="start">{{ reading ? t('正在读取…','Reading…') : busy ? t('正在画曲线…','Drawing…') : t('生成心动曲线','Chart my chat') }}<Icon :name="publicMode ? 'heart' : 'arrow'"/></button>
      </div>
      <div v-if="dragging" class="drop-overlay" @dragleave="dragging=false">{{ t('松手导入聊天文件','Drop your chat file here') }}</div>
    </section>
    <div class="privacy"><Icon name="shield"/>{{ publicMode ? t('免费体验 · 无需登录 · 聊天只在本机处理','Free · No sign-in · Analyzed on this device') : t('默认只在本机分析，聊天内容不会上传','Chats stay on this device by default') }}</div>
  </main>
</template>
<style scoped>
.writing textarea{user-select:text;-webkit-user-select:text;-webkit-touch-callout:default;scroll-margin-top:96px}
.mobile-note{color:#805324;background:#fff6e7;border-radius:12px;padding:9px 12px;margin:4px 0 10px;font-size:13px;line-height:1.55}
.check-end{color:var(--green);margin-right:auto}
.english .intro h1{letter-spacing:-.025em;line-height:1.15}
.english .intro h1 span{margin-left:0}
@media(max-width:660px){.english .actions button{padding:0 10px;gap:6px}}
@media(max-width:365px){.english .actions .secondary{font-size:13px;padding:0 5px}.english .subline{gap:8px;padding:0 9px}}
</style>
