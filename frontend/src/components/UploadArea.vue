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
const reading = ref(false)
const hint = ref('')
const pasteHelp = ref('')
const dragging = ref(false)
const blocked = computed(() => props.busy || reading.value)
const hasText = computed(() => draft.value.trim().length > 0)
let alive = true
let pasteRequest = 0
const touch = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent)
const shortcut = /Mac/i.test(navigator.platform) ? '⌘ + V' : 'Ctrl + V'
const manualHint = touch ? '长按输入框，选择「粘贴」即可。' : '光标已就位，按 ' + shortcut + ' 即可粘贴。'
onMounted(() => window.addEventListener('paste', pasteOnPage))
onUnmounted(() => {
  alive = false
  window.removeEventListener('paste', pasteOnPage)
})
function clear() {
  draft.value = ''
  edited()
  nextTick(() => box.value?.focus())
}
function edited() {
  pasteRequest++
  pasteHelp.value = ''
  hint.value = ''
  fileName.value = ''
  emit('change')
}
async function loadFile(file?: File) {
  dragging.value = false
  if (blocked.value || !file) return
  edited()
  reading.value = true
  try {
    if (!/\.(txt|log)$/i.test(file.name)) throw new Error('请选 TXT 或 LOG 文本文件。也可以直接粘贴聊天内容。')
    if (file.size > 10 * 1024 * 1024) throw new Error('文件超过 10 MB，分成几个小文件再试试。')
    const text = decodeChat(await file.arrayBuffer())
    if (!text.trim()) throw new Error('这份文件是空的，换一份试试。')
    if (!alive) return
    draft.value = text
    fileName.value = file.name
    nextTick(() => { if (box.value) box.value.scrollTop = 0 })
  } catch (err) {
    draft.value = ''
    hint.value = err instanceof Error ? err.message : '没能读取，请重新选一次。'
  } finally {
    reading.value = false
    if (input.value) input.value.value = ''
  }
}
async function append(value:string) {
  edited()
  draft.value = hasText.value ? draft.value.trimEnd() + '\n' + value : value
  await nextTick()
  if (box.value) {
    box.value.setSelectionRange(box.value.value.length,box.value.value.length)
    box.value.scrollTop = box.value.scrollHeight
  }
}
// Parse rich text in an inert template. Never put clipboard nodes in the page.
function plainText(html:string) {
  if(!html) return ''
  const template=document.createElement('template')
  template.innerHTML=html
  const fragment=template.content
  fragment.querySelectorAll('style,script,noscript,iframe,object,svg,template,head').forEach(node=>node.remove())
  fragment.querySelectorAll('br').forEach(node=>node.replaceWith('\n'))
  fragment.querySelectorAll('img').forEach(img=>img.replaceWith(img.alt || ''))
  fragment.querySelectorAll('div,p,li,tr,section,article,blockquote,pre').forEach(node=>node.append('\n'))
  return (fragment.textContent || '').replace(/\u00a0/g,' ').replace(/\n{3,}/g,'\n\n').trim()
}
function pasteOnPage(event: ClipboardEvent) {
  if (blocked.value || event.defaultPrevented || document.querySelector('dialog[open]')) return
  const data=event.clipboardData
  if (!data) return
  const text=data.getData('text/plain')
  const value=text.trim() ? text : plainText(data.getData('text/html'))
  const field=box.value
  // Some chat apps provide both an image and text for a single copy.
  if (value.trim()) {
    if (field && event.target===field) {
      // A second batch must not join the last message to the next sender.
      const atEnd=field.selectionStart===field.value.length
      const separate=atEnd && !!field.value.trim() && !/[\r\n]\s*$/.test(field.value) && !/^\s*[\r\n]/.test(value)
      // Preserve normal caret and undo behaviour on ordinary system paste.
      if (!separate && event.isTrusted && text.trim() && !data.files.length) return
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
    const file = Array.from(data.files).find(f=>/\.(txt|log)$/i.test(f.name))
    if (file) void loadFile(file)
    else {
      pasteRequest++
      pasteHelp.value=''
      hint.value='只收到了图片。请在微信里复制聊天文字，再粘贴到这里。'
    }
  }
}
async function paste() {
  if (blocked.value) return
  // Focus within the original tap. Mobile browsers can reject focus after await.
  const field=box.value!
  field.focus()
  field.setSelectionRange(field.value.length,field.value.length)
  field.scrollTop=field.scrollHeight
  hint.value=''
  emit('change')
  pasteHelp.value=manualHint
  const ticket=++pasteRequest
  const clipboard=navigator.clipboard
  if (!clipboard) return
  try {
    let value=''
    if (clipboard.readText) value=await clipboard.readText()
    if (!value.trim() && clipboard.read && pasteRequest===ticket && alive) {
      value=''
      for(const item of await clipboard.read()) {
        for (const type of ['text/plain','text/html']) {
          if(!item.types.includes(type)) continue
          const part=await (await item.getType(type)).text()
          const content=type==='text/html'?plainText(part):part
          if (!content.trim()) continue
          value+=(value ? '\n' : '')+content
          break
        }
      }
    }
    if (pasteRequest!==ticket || !alive || blocked.value) return
    if (value.trim()) await append(value)
    else pasteHelp.value='没有读到文字，请先复制聊天内容。'+manualHint
  } catch {
    // The input stays editable even while a permission prompt is pending.
    if (pasteRequest===ticket && alive) pasteHelp.value=manualHint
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
        <label for="talk" class="section-title"><Icon name="chat"/>聊天记录</label>
        <button v-if="!hasText" class="link sample" :disabled="blocked" @click="emit('sample')"><Icon name="dice"/>试试示例</button>
        <span v-else class="small">可以分几次粘贴</span>
      </div>
      <div class="writing">
        <textarea id="talk" ref="box" v-model="draft" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" translate="no"
          :readonly="blocked" @input="edited" @keydown.ctrl.enter.prevent="start"
          @keydown.meta.enter.prevent="start" aria-describedby="input-state"
          :placeholder="dragging ? '松手就能导入' : touch ? '长按这里粘贴聊天，或点下方「一键粘贴」' : '在这里按 ' + shortcut + ' 粘贴聊天，或拖入 TXT 文件…'"></textarea>
        <div class="subline row between">
          <span class="ellipsis">{{ fileName ? fileName + ' · ' : '' }}{{ hasText ? draft.length.toLocaleString() + ' 字符' : '不用整理格式，几句话也能玩' }}</span>
          <button v-if="draft" class="link" :disabled="blocked" @click="clear"><Icon name="close"/>清空</button>
        </div>
      </div>
      <div id="input-state" role="status" v-if="error || hint || pasteHelp" class="notice">{{ error || hint || pasteHelp }}</div>
      <div class="row actions">
        <button class="secondary" :disabled="blocked" @click="paste"><Icon name="paste"/>{{hasText?'继续粘贴':'一键粘贴'}}</button>
        <input ref="input" class="sr" type="file" accept=".txt,.log,text/plain" tabindex="-1" aria-label="导入聊天记录" :disabled="blocked" @change="loadFile(input?.files?.[0])">
        <button class="secondary" :disabled="blocked" @click="input?.click()"><Icon name="file"/>{{ fileName ? '换个文件' : '导入文件' }}</button>
        <button class="primary" :disabled="blocked" @click="start">{{ reading ? '正在读取…' : busy ? '正在画曲线…' : '生成心动曲线' }}<Icon :name="publicMode ? 'heart' : 'arrow'"/></button>
      </div>
      <div v-if="dragging" class="drop-overlay" @dragleave="dragging=false">松手导入聊天文件</div>
    </section>
    <div class="privacy"><Icon name="shield"/>{{ publicMode ? '免费体验 · 无需登录 · 聊天只在本机处理' : '默认只在本机分析，聊天内容不会上传' }}</div>
  </main>
</template>
