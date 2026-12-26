<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import UploadArea from './components/UploadArea.vue'
import AnalysisCards from './components/AnalysisCards.vue'
import Icon from './components/Icon.vue'
import { useChat } from './useChat'
import type { Row } from './local'
import { request, poll, discard, redact, makePayload, onlineMode } from './api'

const {draft,filename,error,local,skipped,sample,busy,scrollUp,analyze,reset,nextStory} = useChat(deleteAI)
const ai = shallowRef<Row[]>([])

const showingAI = ref(false)
const visible = computed(()=>showingAI.value ? ai.value : local.value)
const dialog = ref<HTMLDialogElement>()
const modal = ref<'help'|'ai'>('help')
const state = ref<'offline'|'checking'|'missing'|'ready'|'unavailable'>('offline')
const preview = ref('')
const progress = ref({current:0,total:0})
const aiError = ref('')
const thinking = ref(false)
const taskId = ref('')
const confirmIssue = ref('')
let run: AbortController | undefined
function deleteAI(){
  run?.abort()
  thinking.value=false
  showingAI.value=false
  ai.value=[]
  aiError.value=''
  preview.value=''
  const id=taskId.value
  taskId.value=''
  if (id) discard(id).then(ok=>{
    if(!ok) error.value='无法确认服务器已删除。服务会在任务结束约 30 分钟后清理。'
  })
}

function help(){modal.value='help';dialog.value?.showModal()}
async function prepareAI(){
  modal.value='ai'
  confirmIssue.value=''
  aiError.value=''
  preview.value=''
  state.value=onlineMode?'checking':'offline'
  dialog.value?.showModal()
  if(!onlineMode) return
  try {
    const info = await request<{ai_available:boolean}>('/health',{signal:AbortSignal.timeout(4500)})
    if(!dialog.value?.open || modal.value!=='ai') return
    state.value=info.ai_available?'ready':'missing'
    if (info.ai_available) preview.value=redact(local.value)
  } catch {state.value='unavailable'}
}
async function readAI(retry=false) {
  if (thinking.value) return
  let form
  if(!retry){
    try {form=makePayload(local.value,preview.value)}
    catch(err){confirmIssue.value=(err as Error).message;return}
    dialog.value?.close()
    preview.value=''
  }
  const controller=new AbortController()
  run=controller
  const {signal}=controller
  thinking.value=true
  progress.value={current:0,total:0}
  aiError.value=''
  try {
    // If cancelled while the upload completes, still consume the ID so it can be deleted.
    const {task_id:id}=await request<{task_id:string}>(retry ? '/task/'+taskId.value+'/retry':'/generate-kline-async',{method:'POST',body:form})
    if(signal.aborted) {void discard(id);return}
    taskId.value=id
    ai.value=await poll(id,local.value,signal,p=>{progress.value=p})
    showingAI.value=true
    scrollUp()
  } catch(err){
    if(!signal.aborted){
      aiError.value=err instanceof TypeError || err instanceof DOMException ? '连接不上精读服务，已保留本机结果。' : (err as Error).message
      if(!retry) {
        const id = taskId.value
        taskId.value=''
        void discard(id)
      }
    }
  } finally {if(!signal.aborted) thinking.value=false}
}
function leave(){ run?.abort();if(taskId.value) void discard(taskId.value) }
window.addEventListener('pagehide',leave)
onUnmounted(()=>{window.removeEventListener('pagehide',leave);leave()})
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
      <button class="link help" @click="help"><Icon name="help"/>怎么用</button>
    </div>
  </header>
  <UploadArea v-if="!local.length" v-model="draft" v-model:fileName="filename" :busy="busy" :error="error"
    @change="error=''" @analyze="analyze()" @sample="analyze(true)"/>
  <main v-else class="report fade">
    <div class="row between toolbar">
      <button class="link" :disabled="thinking" @click="reset(false)"><Icon name="arrow" class="back"/>修改聊天</button>
      <div class="row">
        <button v-if="sample" class="link sample" :disabled="thinking" @click="nextStory"><Icon name="dice"/>换个示例</button>
        <button v-if="!ai.length && !thinking" class="secondary ai" @click="prepareAI"><Icon name="spark"/>AI 精读</button>
        <template v-if="ai.length && !thinking">
          <button class="link" @click="showingAI=!showingAI">{{showingAI?'看本机版':'看精读版'}}</button>
          <button class="link" @click="deleteAI">删除精读</button>
        </template>
      </div>
    </div>
    <div v-if="thinking" class="progress paper">
      <div class="row between">
        <span aria-live="polite">AI 精读中　{{ progress.total ? progress.current + ' / ' + progress.total : '正在准备…' }}</span>
        <button class="link" @click="deleteAI">取消并删除</button>
      </div>
      <progress :value="progress.total ? progress.current : undefined" :max="progress.total||1"/>
    </div>
    <p v-if="aiError || error" class="notice" role="alert">{{ aiError || error }}</p>
    <AnalysisCards :rows="visible" :sample="sample" :skipped="skipped" :filename="filename" :task="showingAI ? taskId : ''"
      :thinking="thinking" @retry="readAI(true)" @again="reset()"/>
    <div class="privacy">{{ showingAI ? '精读由 DeepSeek 提供，可随时删除服务上的任务。' : '本机版按关键词判断语气，可能读不懂反话。' }}曲线仅供娱乐。</div>
  </main>
  <dialog ref="dialog" aria-labelledby="modal-title" @close="preview=''" @click.self="dialog?.close()">
    <section>
      <div class="row between">
        <h2 id="modal-title">{{ modal==='help' ? '三步画出心动曲线' : 'AI 精读' }}</h2>
        <button class="link close" aria-label="关闭" @click="dialog?.close()"><Icon name="close"/></button>
      </div>
      <template v-if="modal==='help'">
        <h3>1　复制几句聊天</h3>
        <p>在微信或 QQ 里复制几句对话，回到这里点「一键粘贴」。还有下一段？点「继续粘贴」就能接上。也可以拖入 TXT 或 LOG 文件，最多 10 MB。</p>
        <h3>2　点「生成心动曲线」</h3>
        <p>支持中文、英文和中英混聊。微信转发记录可以直接贴，图片只留标记。若剪贴板只提供图片，请打开聊天记录，选中文字再复制。</p>
        <p>鼠标移到图上滚动滚轮就能缩放，按住左键左右拖动，点「看全部」还原。点一个位置可以回看原话。</p>
        <pre>布丁：今天加班，有点累
年糕：辛苦啦，给你留了热汤</pre>
        <h3>3　点曲线，重温那句话</h3>
        <p>每条消息按语气记 −5 到 +5 分，曲线是累加值。消息越多，变化可能越大。它不能判断一个人爱不爱你。</p>
        <p>本机版不上传、不保存聊天。只有选择精读并确认后，预览里的内容才会发给 DeepSeek。</p>
        <button class="primary wide" @click="dialog?.close()">知道啦</button>
      </template>
      <template v-else>
        <template v-if="state==='ready'">
          <p>下方 {{ local.length }} 句将通过精读服务发给 DeepSeek，可能产生费用。昵称栏已去掉，常见电话和邮箱已遮盖。请检查遗漏的私人信息，并确保有权分享。</p>
          <label for="check">发送前可改字，每行保留一句</label>
          <textarea id="check" v-model="preview" spellcheck="false"></textarea>
          <p>精读服务接收预览文字和消息时间，只将文字和序号送给 DeepSeek。任务结束约 30 分钟后清理，可提前删除。已发送的内容无法撤回。</p>
          <p class="notice" v-if="confirmIssue">{{confirmIssue}}</p>
          <button class="primary wide" @click="readAI()">确认发送并精读</button>
        </template>
        <p v-else-if="state==='checking'">正在检查本机的 AI 服务…</p>
        <template v-else>
          <template v-if="state==='offline'">
            <p>你打开的是离线版，刚才的聊天都在这台设备上。</p>
            <p>想用 DeepSeek 时，双击同一文件夹里的 <b>开启AI精读.cmd</b>，在新打开的页面粘贴聊天，再点「AI 精读」。</p>
          </template>
          <p v-else-if="state==='missing'">还没有设置 DeepSeek 密钥。请用「开启AI精读.cmd」启动，或在项目的 .env 文件中设置 DEEPSEEK_API_KEY 后重启。</p>
          <p v-else>精读服务暂时连接不上，请检查启动窗口是否已关闭。</p>
          <button class="secondary wide" @click="dialog?.close()">继续玩本机版</button>
        </template>
      </template>
    </section>
  </dialog>
</template>
