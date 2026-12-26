<script setup lang="ts">
import {computed, ref, onUnmounted} from 'vue'
import SiteHeader from './components/SiteHeader.vue'
import { en, t } from './i18n'
import UploadArea from './components/UploadArea.vue'
import AnalysisCards from './components/AnalysisCards.vue'
import ReportActions from './components/ReportActions.vue'
import Icon from './components/Icon.vue'
import {useChat} from './useChat'

const dialog = ref<HTMLDialogElement>()
const view = ref<'help'|'share'|'feedback'|'card'>('help')
const title = computed(()=>({
  help:t('怎么玩？','How it works'), share:t('邀请朋友一起玩','Invite a friend'),
  feedback:t('玩得怎么样？','How was it?'), card:t('你的心动卡片','Your love chart')
}))
const copied = ref('')
const copyField = ref<HTMLTextAreaElement>()
const mood = ref('')
const improve = ref('')
const card = ref('')
const link = location.origin + location.pathname
const canShare = typeof navigator.share === 'function' && /^https?:$/.test(location.protocol)
const moods = computed(()=>en.value ? ['Fun', 'Okay', 'Confusing'] : ['挺有趣','一般','没看懂'])
const improvements = computed(()=>en.value ? ['Importing', 'The chart', 'Sharing'] : ['导入聊天','曲线解读','分享卡片'])
const feedback = computed(()=>[t('心动曲线体验反馈','Love Kline feedback'),mood.value,improve.value && t('希望改进','Improve ')+improve.value].filter(Boolean).join(' · '))

function open(target:typeof view.value) {
  copied.value=''
  view.value=target
  dialog.value?.showModal()
}
function clearModal() {
  if(card.value) URL.revokeObjectURL(card.value)
  card.value=''
  copied.value=''
  mood.value=''
  improve.value=''
}
function showCard(blob:Blob) {
  clearModal()
  card.value=URL.createObjectURL(blob)
  open('card')
}
function selectText() {
  const field=copyField.value
  if (!field) return
  field.focus()
  field.select()
  field.setSelectionRange(0,field.value.length)
}
async function copy(text:string) {
  const source=copyField.value
  const current=()=>dialog.value?.open && source===copyField.value && source?.value===text
  try {
    await navigator.clipboard.writeText(text)
    if (current()) copied.value=t('已复制，可以粘贴到聊天里了。','Copied. Paste it into your chat.')
  } catch {
    if (!current()) return
    selectText()
    copied.value=t('请长按上方已选中的文字，选择「复制」。','Select Copy to copy the highlighted text.')
  }
}
async function shareLink() {
  copied.value=''
  try { await navigator.share({url:link}) }
  catch(err) {
    if ((err as Error)?.name!=='AbortError' && view.value==='share' && dialog.value?.open) {
      copied.value=t('请点「复制体验链接」，手动发给朋友。','Use Copy link and send it to your friend.')
    }
  }
}
const {draft,filename,error,local,skipped,sample,busy,analyze,reset,nextStory}=useChat(clearModal)
function leave(event:PageTransitionEvent) {
  // The back/forward cache suspends this tab. Keep its draft only in memory.
  if (event.persisted) return
  dialog.value?.close()
  reset()
}
window.addEventListener('pagehide',leave)
onUnmounted(()=>{window.removeEventListener('pagehide',leave);clearModal()})
</script>
<template>
  <SiteHeader :result="!!local.length" @clear="reset()" @share="open('share')" @help="open('help')"/>
  <UploadArea v-if="!local.length" v-model="draft" v-model:fileName="filename" :busy="busy" :error="error"
    @change="error=''" @analyze="analyze()" @sample="analyze(true)"/>
  <main v-else class="report fade">
    <div class="row between toolbar">
      <button class="link" @click="reset(false)"><Icon name="edit"/>{{ t('修改聊天', 'Edit chat') }}</button>
      <div class="row">
        <button v-if="sample" class="link sample" @click="nextStory"><Icon name="dice"/>{{ t('换个示例', 'Next story') }}</button>
        <button class="link" @click="open('share')"><Icon name="link"/>{{ t('邀请朋友', 'Invite') }}</button>
      </div>
    </div>
    <AnalysisCards :rows="local" :sample="sample" :skipped="skipped" :filename="filename" task="" :thinking="false"
      @again="reset()" @preview="showCard"/>
    <div class="privacy">{{ t('按关键词判断语气，偶尔会读不懂反话。结果仅供娱乐。', 'For fun only. Keyword matching can miss sarcasm.') }}</div>
    <ReportActions>
      <button class="link" @click="open('feedback')"><Icon name="chat"/>{{ t('给点反馈', 'Feedback') }}</button>
    </ReportActions>
  </main>
  <dialog ref="dialog" aria-labelledby="modal-title" @close="clearModal" @click.self="dialog?.close()">
    <section>
      <div class="row between">
        <h2 id="modal-title">{{title[view]}}</h2>
        <button class="link close" :aria-label="t('关闭','Close')" @click="dialog?.close()"><Icon name="close"/></button>
      </div>
      <template v-if="view==='help'">
        <template v-if="en">
          <h3>Paste a conversation</h3>
          <p>Paste a Chinese, English or mixed chat. Choose Paste more to add another section. You can also import TXT or LOG files up to 10 MB.</p>
          <p>Images appear as markers. WeChat can leave out text when copying photos on a phone. Check the last message, paste smaller sections or import a text file on your computer.</p>
          <pre>Sam: Long day. Finally home.
Jamie: I saved you some soup!</pre>
          <h3>Chart your chat</h3>
          <p>Each message adds between −5 and +5 points based on keywords and emoji. The line shows the running total. It cannot tell you how someone feels about you.</p>
          <p>Select a point to revisit the messages. Scroll to zoom, drag to explore or use the chart controls to see the full timeline.</p>
          <h3>Share privately</h3>
          <p>Analysis stays on your device. Your link contains no chat or results. The card shows statistics and a chart. Downloaded tables include the original messages.</p>
        </template>
        <template v-else>
        <h3>复制几句聊天</h3>
        <p>复制微信或 QQ 的聊天文字，长按输入框选「粘贴」，也可以点「一键粘贴」。想接着加，就点「继续粘贴」。</p>
        <p>手机微信复制带图片的聊天可能漏字。请核对最后一句，缺少的部分可分段追加，也可以用电脑打开。长聊天可分段复制，或导入 10 MB 以内的 TXT 或 LOG 文件。</p>
        <p>支持中文、英文和中英混聊。微信转发的图文可以一起贴，图片只留标记。若剪贴板只提供图片，请先打开聊天记录，选中文字再复制。</p>
        <pre>布丁：好累，终于下班了
年糕：辛苦啦，给你留了热汤</pre>
        <h3>点「生成心动曲线」</h3>
        <p>每句按关键词和表情记 −5 到 +5 分，按时间或聊天顺序累加。曲线不能判断一个人爱不爱你。</p>
        <p>点图回看原话，左右拖动查看不同片段。电脑用滚轮缩放，手机点「＋」「−」。点「看全部」还原。</p>
        <h3>放心分享</h3>
        <p>聊天只在这台设备上处理。邀请链接不带聊天和结果。卡片包含统计和曲线，昵称及原文只会出现在页面和你主动保存的明细表里。</p>
        </template>
        <button class="primary wide" @click="dialog?.close()">{{ t('知道啦', 'Got it') }}</button>
      </template>
      <template v-else-if="view==='share'">
        <p>{{ t('把链接发给朋友，他们打开后可以试试自己的聊天。链接里不会带上你的记录或结果。', 'Let a friend try their own chat. The link never includes your messages or results.') }}</p>
        <textarea class="copy-field" ref="copyField" readonly :value="link" :aria-label="t('体验链接','Link')" @click="selectText"></textarea>
        <button class="primary wide" @click="copy(link)"><Icon name="link"/>{{ t('复制体验链接', 'Copy link') }}</button>
        <button v-if="canShare" class="secondary wide" @click="shareLink">{{ t('系统分享链接', 'Share link') }}</button>
      </template>
      <template v-else-if="view==='feedback'">
        <p>{{ t('选一下感受，复制后发给邀请你的人。这里不会自动发送任何内容。', 'Choose an option, then copy your feedback and send it to your friend. Nothing is sent automatically.') }}</p>
        <div class="row choices">
          <button v-for="item in moods" :key="item" :aria-pressed="mood===item" @click="mood=item;copied=''">{{item}}</button>
        </div>
        <h3>{{ t('最希望改进哪一步？（可选）', 'What could be better? (optional)') }}</h3>
        <div class="row choices">
          <button v-for="item in improvements" :key="item" :aria-pressed="improve===item"
            @click="improve=improve===item?'':item;copied=''">{{item}}</button>
        </div>
        <textarea v-if="mood" class="copy-field" ref="copyField" readonly :value="feedback" :aria-label="t('体验反馈','Feedback')" @click="selectText"></textarea>
        <button class="primary wide" :disabled="!mood" @click="copy(feedback)">{{ t('复制反馈', 'Copy feedback') }}</button>
      </template>
      <template v-else>
        <img v-if="card" class="card-preview" :src="card" :alt="t('心动曲线统计卡片','Love Kline chart and stats')">
        <p class="center">{{ t('长按图片保存或转发，不含昵称和原文。', 'Press and hold to save or share. Names and messages are excluded.') }}</p>
      </template>
      <p v-if="copied" class="center" role="status">{{copied}}</p>
    </section>
  </dialog>
</template>
<style scoped>
.copy-field{background:#fff4ef;padding:12px 14px;border-radius:12px;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text;font-size:16px;min-height:90px;line-height:1.35;resize:none}
.choices{gap:8px;margin:12px 0;flex-wrap:wrap}
.choices button{border:1px solid #ded3ca;border-radius:13px;flex:1;font-size:14px;padding:0 7px}
.choices button[aria-pressed=true]{border-color:#d6374c;color:#b52c41;background:#fff1ee}
.card-preview{display:block;width:100%;margin:14px 0}
@media(max-width:370px){.toolbar .icon{display:none}}
</style>
