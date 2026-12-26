<script setup lang="ts">
import {computed, ref, onUnmounted} from 'vue'
import UploadArea from './components/UploadArea.vue'
import AnalysisCards from './components/AnalysisCards.vue'
import Icon from './components/Icon.vue'
import {useChat} from './useChat'

const dialog = ref<HTMLDialogElement>()
const view = ref<'help'|'share'|'feedback'|'card'>('help')
const title = {help:'怎么玩？',share:'邀请朋友一起玩',feedback:'玩得怎么样？',card:'你的心动卡片'}
const copied = ref('')
const copyField = ref<HTMLTextAreaElement>()
const mood = ref('')
const improve = ref('')
const card = ref('')
const link = location.origin + location.pathname
const canShare = typeof navigator.share === 'function' && /^https?:$/.test(location.protocol)
const feedback = computed(()=>['心动曲线体验反馈',mood.value,improve.value && '希望改进'+improve.value].filter(Boolean).join(' · '))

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
    if (current()) copied.value='已复制，可以粘贴到聊天里了。'
  } catch {
    if (!current()) return
    selectText()
    copied.value='请长按上方已选中的文字，选择「复制」。'
  }
}
async function shareLink() {
  copied.value=''
  try { await navigator.share({url:link}) }
  catch(err) {
    if ((err as Error)?.name!=='AbortError' && view.value==='share' && dialog.value?.open) {
      copied.value='请点「复制体验链接」，手动发给朋友。'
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
  <header class="top row between">
    <div class="brand">
      <svg viewBox="0 0 44 40" width="40" height="38" fill="none" aria-hidden="true">
        <path d="M22 38C18 36 2 25 2 14C2 3 15-2 22 8C31-2 43 4 42 15C41 24 28 35 22 38Z" fill="#f4475c"/>
        <path d="M9 20h7l3-7 5 13 3-8h7" stroke="#fff" stroke-width="2.9" stroke-linejoin="round" stroke-linecap="round"/>
      </svg>Love Kline
    </div>
    <div class="row nav">
      <button v-if="local.length" class="link" @click="reset()"><Icon name="bin"/>清空退出</button>
      <button v-else class="link" @click="open('share')"><Icon name="link"/>邀请朋友</button>
      <button class="link help" @click="open('help')"><Icon name="help"/>怎么用</button>
    </div>
  </header>
  <UploadArea v-if="!local.length" v-model="draft" v-model:fileName="filename" :busy="busy" :error="error"
    @change="error=''" @analyze="analyze()" @sample="analyze(true)"/>
  <main v-else class="report fade">
    <div class="row between toolbar">
      <button class="link" @click="reset(false)"><Icon name="edit"/>修改聊天</button>
      <div class="row">
        <button v-if="sample" class="link sample" @click="nextStory"><Icon name="dice"/>换个示例</button>
        <button class="link" @click="open('share')"><Icon name="link"/>邀请朋友</button>
      </div>
    </div>
    <AnalysisCards :rows="local" :sample="sample" :skipped="skipped" :filename="filename" task="" :thinking="false"
      @again="reset()" @preview="showCard"/>
    <div class="privacy">按关键词判断语气，偶尔会读不懂反话。结果仅供娱乐。</div>
    <div class="row feedback-bar">
      <button class="link" @click="open('feedback')"><Icon name="chat"/>给点反馈</button>
    </div>
  </main>
  <dialog ref="dialog" aria-labelledby="modal-title" @close="clearModal" @click.self="dialog?.close()">
    <section>
      <div class="row between">
        <h2 id="modal-title">{{title[view]}}</h2>
        <button class="link close" aria-label="关闭" @click="dialog?.close()"><Icon name="close"/></button>
      </div>
      <template v-if="view==='help'">
        <h3>复制几句聊天</h3>
        <p>复制微信或 QQ 的聊天文字，长按输入框选「粘贴」，也可以点「一键粘贴」。想接着加，就点「继续粘贴」。</p>
        <p>手机上没看到「粘贴」时，点输入法的「剪贴板」。微信里还可以点右上角「…」用浏览器打开。长聊天可分段复制，或导入 10 MB 以内的 TXT 或 LOG 文件。</p>
        <p>支持中文、英文和中英混聊。微信转发的图文可以一起贴，图片只留标记。若剪贴板只提供图片，请先打开聊天记录，选中文字再复制。</p>
        <pre>布丁：好累，终于下班了
年糕：辛苦啦，给你留了热汤</pre>
        <h3>点「生成心动曲线」</h3>
        <p>每句按关键词和表情记 −5 到 +5 分，按时间或聊天顺序累加。曲线不能判断一个人爱不爱你。</p>
        <p>点图回看原话，左右拖动查看不同片段。电脑用滚轮缩放，手机点「＋」「−」。点「看全部」还原。</p>
        <h3>放心分享</h3>
        <p>聊天只在这台设备上处理。邀请链接不带聊天和结果。卡片包含统计和曲线，昵称及原文只会出现在页面和你主动保存的明细表里。</p>
        <button class="primary wide" @click="dialog?.close()">知道啦</button>
      </template>
      <template v-else-if="view==='share'">
        <p>把链接发给朋友，他们打开后可以试试自己的聊天。链接里不会带上你的记录或结果。</p>
        <textarea class="copy-field" ref="copyField" readonly :value="link" aria-label="体验链接" @click="selectText"></textarea>
        <button class="primary wide" @click="copy(link)"><Icon name="link"/>复制体验链接</button>
        <button v-if="canShare" class="secondary wide" @click="shareLink">系统分享链接</button>
      </template>
      <template v-else-if="view==='feedback'">
        <p>选一下感受，复制后发给邀请你的人。这里不会自动发送任何内容。</p>
        <div class="row choices">
          <button v-for="item in ['挺有趣','一般','没看懂']" :key="item" :aria-pressed="mood===item" @click="mood=item;copied=''">{{item}}</button>
        </div>
        <h3>最希望改进哪一步？（可选）</h3>
        <div class="row choices">
          <button v-for="item in ['导入聊天','曲线解读','分享卡片']" :key="item" :aria-pressed="improve===item"
            @click="improve=improve===item?'':item;copied=''">{{item}}</button>
        </div>
        <textarea v-if="mood" class="copy-field" ref="copyField" readonly :value="feedback" aria-label="体验反馈" @click="selectText"></textarea>
        <button class="primary wide" :disabled="!mood" @click="copy(feedback)">复制反馈</button>
      </template>
      <template v-else>
        <img v-if="card" class="card-preview" :src="card" alt="心动曲线统计卡片">
        <p class="center">长按图片保存或转发，不含昵称和原文。</p>
      </template>
      <p v-if="copied" class="center" role="status">{{copied}}</p>
    </section>
  </dialog>
</template>
<style scoped>
.feedback-bar{justify-content:center;margin:8px 0}
.copy-field{background:#fff4ef;padding:12px 14px;border-radius:12px;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text;font-size:16px;min-height:90px;line-height:1.35;resize:none}
.choices{gap:8px;margin:12px 0;flex-wrap:wrap}
.choices button{border:1px solid #ded3ca;border-radius:13px;flex:1;font-size:14px;padding:0 7px}
.choices button[aria-pressed=true]{border-color:#d6374c;color:#b52c41;background:#fff1ee}
.card-preview{display:block;width:100%;margin:14px 0}
@media(max-width:370px){.nav .icon{display:none}.toolbar .icon{display:none}}
</style>
