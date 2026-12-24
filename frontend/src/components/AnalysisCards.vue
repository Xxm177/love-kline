<script setup lang="ts">
import { computed, ref, shallowRef, watch, nextTick } from 'vue'
import Icon from './Icon.vue'
import KlineChart from './KlineChart.vue'
import Friends from './Friends.vue'
import { signed, summarize } from '../report'
import { request } from '../api'
import { saveCard, saveDetails, download } from '../save'
import type { Row } from '../local'
const publicMode = import.meta.env.MODE === 'public'

const props=defineProps<{rows:Row[];sample:boolean;skipped:number;filename:string;task:string;thinking:boolean}>()
const emit=defineEmits<{again:[];retry:[];preview:[blob:Blob]}>()
const report=computed(()=>summarize(props.rows))
const label=computed(()=>(props.sample?'示例 · ':'')+(!publicMode && props.task?'AI 精读':'本机分析'))
const chart=ref<InstanceType<typeof KlineChart>>()
const art=ref<HTMLElement>()
const active=ref(0)
const focus=ref(0)
const quote=computed(()=>props.rows[focus.value])
const shown=ref(false)
const page=ref(1)
const detailTop=ref<HTMLElement>()
const reason=shallowRef<Row[]>([])
const reasonIssue=ref('')
const exportIssue=ref('')
const loadingDetails=ref(false)
const saving=ref(false)
const sort=ref('time')
const pageSize=100
const pages=computed(()=>Math.ceil(props.rows.length/pageSize))
const ordered=computed(()=>{
  if(props.task || sort.value==='time') return props.rows
  const sortBy=sort.value
  return [...props.rows].sort((a,b)=>sortBy==='positive' ? b.score!-a.score! : sortBy==='negative' ? a.score!-b.score! :
    sortBy==='sender' ? a.sender.localeCompare(b.sender,'zh') : a.dimension.localeCompare(b.dimension,'zh'))
})
const details=computed(()=>ordered.value.slice((page.value-1)*pageSize,page.value*pageSize))
const colors=['#fa6372','#ffb757','#50b1a2','#a998d6','#f59164','#68b3d2','#f5a5bf','#609686','#c49479','#7b96cf','#bfb6b0']
const ring=computed(()=>{
  let start=0
  return 'conic-gradient('+report.value.dims.map(([,n],i)=>{
    const from=start
    start+=n/report.value.scored*100
    return colors[i]+' '+from+'% '+start+'%'
  }).join(',')+')'
})
function pick(index:number){
  focus.value=index
  const bars=report.value.bars
  active.value=report.value.days ? Math.max(0,bars.findIndex(b=>b.label===props.rows[index].time.slice(0,10))) :
    Math.max(0,bars.findIndex(b=>Number(b.short)>index))
}
function select(index:number){
  active.value=index
  focus.value=report.value.bars[index].favorite
}
function another(){
  const list=report.value.favorites
  pick(list[(list.indexOf(focus.value)+1)%list.length])
}
watch(()=>props.rows,()=>{
  const summary=report.value
  pick(summary.favorites[0] ?? summary.bars[0].favorite)
  page.value=1
  sort.value='time'
  shown.value=false
  exportIssue.value=''
},{immediate:true})
if(!publicMode) watch([shown,page,()=>props.task,()=>props.rows],async([open,p,task],_,clean)=>{
  reason.value=[]
  reasonIssue.value=''
  loadingDetails.value=false
  if (!open || !task) return
  const ctrl=new AbortController()
  clean(()=>ctrl.abort())
  loadingDetails.value=true
  try {
    const value=await request<{messages:Row[]}>('/task/'+task+'/messages?page='+p+'&page_size='+pageSize,{signal:ctrl.signal})
    if(!ctrl.signal.aborted) reason.value=value.messages
  } catch {
    if(!ctrl.signal.aborted) reasonIssue.value='精读理由暂时无法获取，任务可能已经过期。'
  } finally { if(!ctrl.signal.aborted) loadingDetails.value=false }
})
function turn(to:number){
  page.value=to
  nextTick(()=>detailTop.value?.scrollIntoView({block:'start'}))
}
async function save(mode:'png'|'table'){
  exportIssue.value=''
  saving.value=true
  try{
    if(mode==='png') {
      const png=await saveCard(report.value,chart.value!.imageSource(),art.value!.querySelector('svg')!,label.value)
      if(publicMode && /MicroMessenger|iPhone|iPad|iPod/i.test(navigator.userAgent)) emit('preview',png)
      else download(png,'心动曲线.png')
    }
    else if(publicMode || !props.task || !props.rows[0].time) saveDetails(props.rows)
    else {
      const response=await fetch('/api/task/'+props.task+'/export',{signal:AbortSignal.timeout(90000)})
      if(!response.ok) throw Error()
      download(await response.blob(),'精读明细.xlsx')
    }
  }catch{exportIssue.value='保存失败，请确认任务未过期并允许浏览器下载。'}
  finally {saving.value=false}
}
</script>

<template>
  <div class="summary row between">
    <div>
      <p class="eyebrow">{{ label }}　/　{{ rows.length.toLocaleString() }} 句{{ report.days ? ' · '+report.bars.length+' 天' : '' }}</p>
      <h1>{{ report.title }}</h1>
      <p class="fact">{{ report.fact }}</p>
      <p class="moods"><b>升温 {{ report.positive }}</b>　平稳 {{ report.neutral }}　<span>降温 {{ report.negative }}</span></p>
      <p class="small ellipsis" v-if="filename">{{ filename }}</p>
    </div>
    <div ref="art" class="mini"><Friends/></div>
  </div>
  <div class="notice" v-if="skipped">有 {{ skipped }} 行没识别出来，未计入曲线。可点「修改聊天」查看原文。</div>
  <div class="notice row between" v-if="report.missing">
    <span>已评分 {{report.scored}} / {{rows.length}}，缺少 {{report.missing}} 条，已从统计中排除。</span>
    <button class="secondary" :disabled="thinking" @click="$emit('retry')">只补评缺失项</button>
  </div>
  <div class="report-grid">
    <KlineChart :bars="report.bars" :days="report.days" :active="active" @select="select" ref="chart"/>
    <section class="paper moment">
      <div class="row between">
        <h2 class="section-title"><Icon name="heart"/>{{ quote.score!>0 ? '心动瞬间' : '聊天回放' }}</h2>
        <button v-if="report.favorites.length && (report.favorites.length>1 || quote.score!<=0)" @click="another" class="link"><Icon name="again"/>换一句</button>
      </div>
      <div class="quote" :key="focus" aria-live="polite">
        <span class="mark">“</span>
        <blockquote>{{quote.message}}</blockquote>
        <p class="by">{{quote.sender || '第 '+(focus+1)+' 条'}} {{quote.time}}</p>
      </div>
      <div class="tag">{{quote.dimension}}　{{signed(quote.score!)}}</div>
      <p class="small" v-if="quote.reason">{{quote.reason}}</p>
      <p class="small" v-else-if="!publicMode">展开下方明细，看看 AI 的理由。</p>
    </section>
  </div>
  <div class="stats paper">
    <section>
      <h2 class="section-title">聊天语气</h2>
      <div class="row breakdown">
        <div class="donut" :style="{background:ring}"><div>均分<b>{{ (report.total/report.scored).toFixed(1) }}</b></div></div>
        <div class="legend">
          <span v-for="([dim,n],i) in report.dims" :key="dim"><i :style="{background:colors[i]}"/>{{dim}} {{n}}</span>
        </div>
      </div>
    </section>
    <section>
      <h2 class="section-title">{{report.speakers.length>1 ? '谁的话更多？' : '这段聊天'}}</h2>
      <template v-if="report.speakers.length>1">
        <div v-for="([sender,n],i) in report.speakers.slice(0,3)" :key="sender" class="speaker">
          <span class="ellipsis">{{sender}}</span>
          <div><i :style="{width:100*n/rows.length+'%',background:colors[i]}"/></div>
          <span>{{n}} 句</span>
        </div>
        <p v-if="report.speakers.length>3" class="small">只展示消息最多的三位</p>
      </template>
      <p v-else class="plain">共 {{rows.length}} 句，累计 {{signed(report.total)}} 分。{{rows[0].time ? '已按时间先后排列。' : '没有完整日期，已按消息顺序画图。' }} 加上昵称还能看看谁说得更多。</p>
    </section>
  </div>
  <section ref="detailTop" class="paper details">
    <button class="section-title between wide" :aria-expanded="shown" @click="shown=!shown">
      <span class="row"><Icon name="book"/>逐句看看 · {{ rows.length.toLocaleString() }}</span><Icon name="down" :class="{back:shown}"/>
    </button>
    <template v-if="shown">
      <div class="row between tools">
        <select v-if="!task" v-model="sort" @change="page=1" aria-label="明细排序">
          <option value="time">聊天顺序</option><option value="positive">高分在前</option><option value="negative">低分在前</option>
          <option value="sender">按昵称</option><option value="dimension">按语气</option>
        </select>
        <button class="link" :disabled="saving" @click="save('table')"><Icon name="save"/>{{!publicMode && task && rows[0].time ? '保存精读表格' : '保存含原文的表格'}}</button>
      </div>
      <p class="small" v-if="!publicMode && (reasonIssue || loadingDetails)">{{reasonIssue || '正在读取精读理由…'}}</p>
      <div v-for="(r,i) in details" :key="i" class="msg">
        <span>{{r.time || (page-1)*pageSize+i+1}}　{{r.sender}}</span>
        <div>{{r.message}}<p class="small">{{ reason[i]?.reason || r.reason }}</p></div>
        <b :class="{cool:r.score!==null && r.score<0,flat:!r.score}">{{r.score===null?'未评分':r.dimension+' '+signed(r.score)}}</b>
      </div>
      <div v-if="pages>1" class="row pages">
        <button class="secondary" :disabled="page<=1" @click="turn(page-1)">上一页</button>
        {{page}} / {{pages}}
        <button class="secondary" :disabled="page>=pages" @click="turn(page+1)">下一页</button>
      </div>
    </template>
  </section>
  <p v-if="exportIssue" class="notice">{{exportIssue}}</p>
  <div class="row savebar">
    <button class="secondary" :disabled="thinking" @click="$emit('again')"><Icon name="again"/>再测一段</button>
    <button class="primary" :disabled="saving" @click="save('png')"><Icon name="save"/>保存心动卡片</button>
  </div>
  <p class="small center">卡片不含昵称和聊天原文</p>
</template>
