<script setup lang="ts">
import { computed, ref, shallowRef, watch, nextTick } from 'vue'
import Icon from './Icon.vue'
import KlineChart from './KlineChart.vue'
import Friends from './Friends.vue'
import { signed, summarize, reportText } from '../report'
import { en, t } from '../i18n'
import { request } from '../api'
import { saveCard, saveDetails, download } from '../save'
import type { Row } from '../local'
const publicMode = import.meta.env.MODE === 'public'

const props=defineProps<{rows:Row[];sample:boolean;skipped:number;filename:string;task:string;thinking:boolean}>()
const emit=defineEmits<{again:[];retry:[];preview:[blob:Blob]}>()
const report=computed(()=>summarize(props.rows))
const label=computed(()=>(props.sample?t('示例 · ','Sample · '):'')+(!publicMode && props.task?t('AI 精读','AI review'):t('本机分析','On-device')))
const describe=(text:string)=>reportText(text,en.value)
const messages=(n:number)=>n.toLocaleString()+t(' 句',n===1?' message':' messages')
const chart=ref<InstanceType<typeof KlineChart>>()
const art=ref<HTMLElement>()
const active=ref(0)
const focus=ref(0)
const quote=computed(()=>props.rows[focus.value])
const shown=ref(false)
const page=ref(1)
const detailTop=ref<HTMLElement>()
const reason=shallowRef<Row[]>([])
const reasonIssue=ref(false)
const exportIssue=ref(false)
const loadingDetails=ref(false)
const saving=ref(false)
const sort=ref('time')
const pageSize=100
const pages=computed(()=>Math.ceil(props.rows.length/pageSize))
const ordered=computed(()=>{
  if(props.task || sort.value==='time') return props.rows
  const sortBy=sort.value
  const collator=new Intl.Collator(t('zh','en'))
  return [...props.rows].sort((a,b)=>sortBy==='positive' ? b.score!-a.score! : sortBy==='negative' ? a.score!-b.score! :
    sortBy==='sender' ? collator.compare(a.sender,b.sender) : collator.compare(describe(a.dimension),describe(b.dimension)))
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
  exportIssue.value=false
},{immediate:true})
if(!publicMode) watch([shown,page,()=>props.task,()=>props.rows],async([open,p,task],_,clean)=>{
  reason.value=[]
  reasonIssue.value=false
  loadingDetails.value=false
  if (!open || !task) return
  const ctrl=new AbortController()
  clean(()=>ctrl.abort())
  loadingDetails.value=true
  try {
    const value=await request<{messages:Row[]}>('/task/'+task+'/messages?page='+p+'&page_size='+pageSize,{signal:ctrl.signal})
    if(!ctrl.signal.aborted) reason.value=value.messages
  } catch {
    if(!ctrl.signal.aborted) reasonIssue.value=true
  } finally { if(!ctrl.signal.aborted) loadingDetails.value=false }
})
function turn(to:number){
  page.value=to
  nextTick(()=>detailTop.value?.scrollIntoView({block:'start'}))
}
async function save(mode:'png'|'table'){
  exportIssue.value=false
  const english=en.value
  saving.value=true
  try{
    if(mode==='png') {
      const png=await saveCard(report.value,chart.value!.imageSource(),art.value!.querySelector('svg')!,label.value,english)
      if(publicMode && /MicroMessenger|iPhone|iPad|iPod/i.test(navigator.userAgent)) emit('preview',png)
      else download(png,english?'love-kline.png':'心动曲线.png')
    }
    else if(publicMode || !props.task || !props.rows[0].time) saveDetails(props.rows,english)
    else {
      const response=await fetch('/api/task/'+props.task+'/export',{signal:AbortSignal.timeout(90000)})
      if(!response.ok) throw Error()
      download(await response.blob(),english?'ai-review.xlsx':'精读明细.xlsx')
    }
  }catch{exportIssue.value=true}
  finally {saving.value=false}
}
</script>

<template>
  <div class="summary row between">
    <div>
      <p class="eyebrow">{{ label }}　/　{{ messages(rows.length) }}{{ report.days ? ' · '+report.bars.length+t(' 天',report.bars.length===1?' day':' days') : '' }}</p>
      <h1>{{ t(report.title,report.titleEn) }}</h1>
      <p class="fact">{{ t(report.fact,report.factEn) }}</p>
      <p class="moods">
        <b>{{t('升温','Warmer')}} <strong>{{report.positive}}</strong></b>
        <em>{{t('平稳','Steady')}} <strong>{{report.neutral}}</strong></em>
        <span>{{t('降温','Cooler')}} <strong>{{report.negative}}</strong></span>
      </p>
      <p class="small ellipsis" v-if="filename">{{ filename }}</p>
    </div>
    <div ref="art" class="mini"><Friends/></div>
  </div>
  <div class="notice" v-if="skipped">{{t('有 '+skipped+' 行没识别出来，未计入曲线。可点「修改聊天」查看原文。','We couldn’t read '+skipped+(skipped===1?' line.':' lines.')+' Choose “Edit chat” to check the original text.')}}</div>
  <div class="notice row between" v-if="report.missing">
    <span>{{t('已评分 '+report.scored+' / '+rows.length+'，缺少 '+report.missing+' 条，已从统计中排除。','Scored '+report.scored+' / '+rows.length+'. The stats exclude '+report.missing+' unscored.')}}</span>
    <button class="secondary" :disabled="thinking" @click="$emit('retry')">{{t('只补评缺失项','Retry missing scores')}}</button>
  </div>
  <div class="report-grid">
    <KlineChart :bars="report.bars" :days="report.days" :active="active" @select="select" ref="chart"/>
    <section class="paper moment">
      <div class="row between">
        <h2 class="section-title"><Icon name="heart"/>{{ quote.score!>0 ? t('心动瞬间','Highlight') : t('聊天回放','Replay') }}</h2>
        <button v-if="report.favorites.length && (report.favorites.length>1 || quote.score!<=0)" @click="another" class="link"><Icon name="again"/>{{t('换一句','Next')}}</button>
      </div>
      <div class="quote" :key="focus" aria-live="polite">
        <span class="mark">“</span>
        <blockquote>{{quote.message}}</blockquote>
        <p class="by">{{quote.sender || t('第 '+(focus+1)+' 条','Message '+(focus+1))}} {{quote.time}}</p>
      </div>
      <div class="tag">{{describe(quote.dimension)}}　{{signed(quote.score!)}}</div>
      <p class="small" v-if="quote.reason">{{describe(quote.reason)}}</p>
      <p class="small" v-else-if="!publicMode">{{t('展开下方明细，看看 AI 的理由。','Open the message list below for AI notes in Chinese.')}}</p>
    </section>
  </div>
  <div class="stats paper">
    <section>
      <h2 class="section-title">{{t('聊天语气','Tone of the chat')}}</h2>
      <div class="row breakdown">
        <div class="donut" :style="{background:ring}"><div>{{t('均分','Average')}}<b>{{ (report.total/report.scored).toFixed(1) }}</b></div></div>
        <div class="legend">
          <span v-for="([dim,n],i) in report.dims" :key="dim"><i :style="{background:colors[i]}"/>{{describe(dim)}} {{n}}</span>
        </div>
      </div>
    </section>
    <section>
      <h2 class="section-title">{{report.speakers.length>1 ? t('谁的话更多？','Who sent more?') : t('这段聊天','About this chat')}}</h2>
      <template v-if="report.speakers.length>1">
        <div v-for="([sender,n],i) in report.speakers.slice(0,3)" :key="sender" class="speaker">
          <span class="ellipsis">{{sender}}</span>
          <div><i :style="{width:100*n/rows.length+'%',background:colors[i]}"/></div>
          <span>{{messages(n)}}</span>
        </div>
        <p v-if="report.speakers.length>3" class="small">{{t('只展示消息最多的三位','Showing the three most active senders')}}</p>
      </template>
      <p v-else-if="en" class="plain">{{messages(rows.length)}} · {{signed(report.total)}} total. {{rows[0].time ? 'Sorted by time.' : 'Dates are missing, so the chart follows the message order.'}} Add names to see who sent more.</p>
      <p v-else class="plain">共 {{rows.length}} 句，累计 {{signed(report.total)}} 分。{{rows[0].time ? '已按时间先后排列。' : '没有完整日期，已按消息顺序画图。' }} 加上昵称还能看看谁说得更多。</p>
    </section>
  </div>
  <section ref="detailTop" class="paper details">
    <button class="section-title between wide" :aria-expanded="shown" @click="shown=!shown">
      <span class="row"><Icon name="book"/>{{t('逐句看看','Messages')}} · {{ rows.length.toLocaleString() }}</span><Icon name="down" :class="{back:shown}"/>
    </button>
    <template v-if="shown">
      <div class="row between tools">
        <select v-if="!task" v-model="sort" @change="page=1" :aria-label="t('明细排序','Sort messages')">
          <option value="time">{{t('聊天顺序','Chat order')}}</option><option value="positive">{{t('高分在前','Highest first')}}</option><option value="negative">{{t('低分在前','Lowest first')}}</option>
          <option value="sender">{{t('按昵称','By sender')}}</option><option value="dimension">{{t('按语气','By tone')}}</option>
        </select>
        <button class="link" :disabled="saving" @click="save('table')"><Icon name="save"/>{{!publicMode && task && rows[0].time ? t('保存精读表格','Save Excel file (Chinese)') : t('保存含原文的表格','Save CSV with messages')}}</button>
      </div>
      <p class="small" v-if="!publicMode && (reasonIssue || loadingDetails)">{{reasonIssue ? t('精读理由暂时无法获取，任务可能已经过期。','Couldn’t load notes. The review may have expired.') : t('正在读取精读理由…','Loading notes…')}}</p>
      <div v-for="(r,i) in details" :key="i" class="msg">
        <span>{{r.time || (page-1)*pageSize+i+1}}　{{r.sender}}</span>
        <div>{{r.message}}<p class="small">{{ reason[i]?.reason || describe(r.reason) }}</p></div>
        <b :class="{cool:r.score!==null && r.score<0,flat:!r.score}">{{r.score===null?t('未评分','Unscored'):describe(r.dimension)+' '+signed(r.score)}}</b>
      </div>
      <div v-if="pages>1" class="row pages">
        <button class="secondary" :disabled="page<=1" @click="turn(page-1)">{{t('上一页','Previous')}}</button>
        {{page}} / {{pages}}
        <button class="secondary" :disabled="page>=pages" @click="turn(page+1)">{{t('下一页','Next')}}</button>
      </div>
    </template>
  </section>
  <p v-if="exportIssue" class="notice">{{t('保存失败，请确认任务未过期并允许浏览器下载。','Couldn’t save. Allow browser downloads and check that your session is still active.')}}</p>
  <div class="row savebar">
    <button class="secondary" :disabled="thinking" @click="$emit('again')"><Icon name="again"/>{{t('再测一段','New chat')}}</button>
    <button class="primary" :disabled="saving" @click="save('png')"><Icon name="save"/>{{t('保存心动卡片','Save card')}}</button>
  </div>
  <p class="small center">{{t('卡片不含昵称和聊天原文','The card leaves out names and messages.')}}</p>
</template>

<style scoped>
.notice.row,.pages,.savebar,.moment>.row {flex-wrap:wrap}
.moods {display:flex;gap:0 1em;flex-wrap:wrap}
.moods em {font-style:normal}
.moods strong {font-weight:inherit}
@media(min-width:901px){.summary>div:first-child{max-width:63%}}
@media(max-width:460px){
  .summary:lang(en)>div:first-child{width:100%;max-width:100%}
  .summary:lang(en) .fact,.summary:lang(en) .moods{max-width:66%}
  .moods:lang(en){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));font-size:12px;line-height:1.6;gap:5px;text-align:center}
  .moods:lang(en) strong{display:block;font-size:14px}
  .summary:lang(en) h1{font-size:clamp(24px,7vw,30px)}
  .speaker:lang(en) span:last-child{font-size:12px}
  .pages{gap:8px}
}
</style>
