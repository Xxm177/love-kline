<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import Icon from './Icon.vue'
import { direction, displayBars, mergeBars, movement, reportText, signed, type Bar } from '../report'
import { en, t } from '../i18n'
const props = defineProps<{bars:Bar[]; days:boolean; active:number}>()
const emit = defineEmits<{select:[index:number]}>()
const box = ref<HTMLElement>()
const chart = ref<SVGSVGElement>()
const width = ref(640)
const candles = ref(false)
const hovered = ref(-1)
const limit = ref(0)
const offset = ref(0)
const dragging = ref(false)
const total = computed(() => props.bars.length)
const minimum = computed(() => total.value > 2 ? 2 : 1)
const count = computed(() => Math.min(total.value, limit.value || total.value))
const start = computed(() => Math.min(offset.value, total.value - count.value))
const end = computed(() => start.value + count.value)
const plotted = computed(() => displayBars(props.bars))
const data = computed(() => plotted.value.slice(start.value, end.value))
const inView = (i:number) => i >= start.value && i < end.value
const focus = computed(() => inView(hovered.value) ? hovered.value :
  inView(props.active) ? props.active : start.value + Math.floor(count.value / 2))
const current = computed(() => plotted.value[focus.value])
const pointLabel = computed(() => {
  const text = current.value.label
  return en.value && !props.days ? text.replace(/^第 (.+) 条$/, '#$1') : text
})
const volumeText = (n:number) => n + t(' 条', n === 1 ? ' message' : ' messages')
const observer = new ResizeObserver(([e]) => { width.value = Math.max(245, Math.floor(e.contentRect.width)) })
onMounted(() => { if (box.value) observer.observe(box.value) })
onUnmounted(() => observer.disconnect())
watch(() => props.bars, reset)
watch(() => props.active, n => {
  if (n < start.value) offset.value = n
  else if (n >= end.value) offset.value = n - count.value + 1
})
const drawing = computed(() => {
  const points = data.value
  let top = 0, low = 0, maxVolume = 1
  points.forEach(p => {
    top = Math.max(top, p.high)
    low = Math.min(low, p.low)
    maxVolume = Math.max(maxVolume, p.volume)
  })
  const range = Math.max(4, top-low)
  const unit = Math.ceil(range / 4)
  if (top === 0 && low === 0) low = -2
  const y = (n:number) => 192 - (n-low) * 39 / unit
  const left = String(Math.abs(low)+4*unit).length * 8 + 19
  const step = (width.value-left-20) / points.length
  const x = (i:number) => left + (i+0.5)*step
  const labels = Math.max(2,Math.floor((width.value-left)/74))
  const gap = Math.max(1, Math.ceil((points.length-1)/(labels-1)))
  const grid = Array.from({length:5}, (_,i) => low+i*unit)
  const show = (i:number) => i === points.length-1 || (i % gap === 0 && (points.length-1-i)*step > 44)
  // Bound output size even for multi-year histories. Keep the extrema in each bucket.
  const size = Math.max(1,Math.ceil(points.length / (width.value / 6)))
  const dots: (Bar & { x:number; i:number; color:string; title:string })[] = []
  for (let i=0; i<points.length; i+=size) {
    const part = points.slice(i,i+size)
    const n = i+part.length-1
    const item = mergeBars(part)
    maxVolume = Math.max(maxVolume,item.volume)
    dots.push({...item,x:x((i+n)/2), i:n, ...direction(item)})
  }
  const curve = dots.map((p,i) => {
    if (i === 0) return 'M'+p.x+' '+y(p.close)
    const prev = dots[i-1]
    const mid = (prev.x+p.x)/2
    return 'C'+mid+' '+y(prev.close)+' '+mid+' '+y(p.close)+' '+p.x+' '+y(p.close)
  }).join(' ')
  function average(n:number) {
    let line = ''
    for (const item of dots) {
      const end = item.i + start.value + 1
      if (end<n) continue
      const avg = props.bars.slice(end-n,end).reduce((sum,p) => sum+p.close,0)/n
      line += (line ? ' L' : 'M') + item.x+' '+y(avg)
    }
    return line
  }
  const fill = curve + ' V199 H'+dots[0].x+' Z'
  const ticks = points.flatMap((p,i) => show(i) ? [{x:x(i), short:p.short}] : [])
  return { grid, dots, left, x, y, curve, fill, ticks, ma5:average(5), ma10:average(10), maxVolume, size,
    body:Math.min(25, step*size*0.52) }
})
const mark = computed(() => {
  const i = focus.value - start.value
  const plot = drawing.value
  const dot = plot.dots[Math.floor(i / plot.size)]
  // Merged bars are painted at their group's center, with its last close.
  return {x:dot.i === i ? dot.x : plot.x(i), y:plot.y(data.value[i].close)}
})
function position(e: MouseEvent) {
  const r = chart.value!.getBoundingClientRect()
  const left = drawing.value.left * r.width / width.value
  const span = Math.max(1, r.width - left - 20 * r.width / width.value)
  return {span, ratio:Math.max(0, Math.min(1, (e.clientX-r.left-left) / span))}
}
function slot(ratio:number, size:number) {
  return Math.min(size - 1, Math.floor(ratio * size))
}
function nearest(e: MouseEvent) {
  const index = slot(position(e).ratio, count.value)
  const dot = drawing.value.dots[Math.floor(index / drawing.value.size)]
  return start.value + dot.i
}

function setWindow(size:number, first:number) {
  limit.value = size < total.value ? size : 0
  offset.value = Math.max(0, Math.min(total.value - size, Math.round(first)))
  hovered.value = -1
}
function zoom(inward:boolean, ratio?:number) {
  const size = inward ? Math.max(minimum.value, Math.floor(count.value * 0.75))
    : Math.min(total.value, Math.ceil(count.value / 0.75))
  // The pointer must stay over the same interval, even from three bars to two.
  const shift = ratio === undefined ? (count.value - size) / 2 :
    slot(ratio, count.value) - slot(ratio, size)
  setWindow(size, start.value + shift)
}
let scroll = 0
function wheel(e:WheelEvent) {
  if (gesture || e.ctrlKey || e.metaKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
  const inward = e.deltaY < 0
  if (inward ? count.value <= minimum.value : count.value >= total.value) return
  e.preventDefault()
  // Group tiny, high-frequency trackpad deltas without slowing a mouse wheel.
  const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 260 : 1)
  scroll = Math.sign(delta) === Math.sign(scroll) ? scroll + delta : delta
  if (Math.abs(scroll) < 28) return
  scroll = 0
  zoom(inward, position(e).ratio)
  hovered.value = nearest(e)
}

let gesture: {id:number; x:number; y:number; span:number; size:number; first:number} | undefined
let suppressClick = false
function begin(e:PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return
  suppressClick = false
  if (total.value < 2) return
  const {span, ratio} = position(e)
  // At full extent, dragging opens a detail window under the pointer.
  const size = limit.value || Math.max(minimum.value, Math.floor(total.value * 0.6))
  gesture = { id:e.pointerId, x:e.clientX, y:e.clientY, span, size,
    first:start.value + (count.value - size) * ratio }
  chart.value!.setPointerCapture(e.pointerId)
}
function move(e:PointerEvent) {
  if (!gesture) {
    if (e.pointerType !== 'touch') hovered.value = nearest(e)
    return
  }
  if (gesture.id !== e.pointerId) return
  const dx = e.clientX - gesture.x
  if (!dragging.value) {
    if (Math.abs(dx) < 5) return
    if (e.pointerType === 'touch' && Math.abs(dx) < Math.abs(e.clientY - gesture.y)) return
    dragging.value = true
    suppressClick = true
  }
  setWindow(gesture.size, gesture.first - dx / gesture.span * gesture.size)
  hovered.value = nearest(e)
}
function finish(e:PointerEvent) {
  if (gesture?.id !== e.pointerId) return
  gesture = undefined
  dragging.value = false
  if (e.pointerType === 'touch' || e.type === 'pointercancel') hovered.value = -1
}
function reset() {
  gesture = undefined
  dragging.value = false
  suppressClick = false
  scroll = 0
  setWindow(total.value, 0)
}
function imageSource() {
  return new XMLSerializer().serializeToString(chart.value!)
}
defineExpose({imageSource})
</script>

<template>
  <section class="paper chart-panel">
    <div class="row between">
      <h2 class="section-title"><Icon name="chart"/>{{t('心动走势','Trend')}}</h2>
      <div class="segment">
        <button :aria-pressed="!candles" @click="candles=false">{{t('曲线','Line')}}</button>
        <button :aria-pressed="candles" @click="candles=true">{{t('K 线','Candles')}}</button>
      </div>
    </div>
    <div ref="box" class="chart-area" :class="{movable:total>1,dragging}">
      <svg ref="chart" xmlns="http://www.w3.org/2000/svg" role="img" :aria-label="t('累计走势。','Running score. ') + pointLabel + t('，累计 ', ' · Total ') + current.close"
        :viewBox="'0 0 '+width+' 260'" font-family="Arial, sans-serif" font-size="12" width="100%" height="260"
        @pointerdown="begin" @pointermove="move" @pointerleave="hovered=-1" @pointerup="finish"
        @pointercancel="finish" @lostpointercapture="finish" @wheel="wheel"
        @click="!suppressClick && emit('select', nearest($event))">
        <defs>
          <linearGradient id="pinkFill" x1="0" x2="0" y1="0" y2="1">
            <stop stop-color="#ff8790" stop-opacity=".46"/><stop offset="1" stop-color="#ffb6bd" stop-opacity=".06"/>
          </linearGradient>
          <clipPath id="plot"><rect :x="drawing.left" y="22" :width="width-drawing.left" height="177"/></clipPath>
        </defs>
        <g v-for="n in drawing.grid" :key="n">
          <text :x="drawing.left-10" :y="drawing.y(n)+4" text-anchor="end" fill="#826e69">{{ n }}</text>
          <path :d="'M'+drawing.left+' '+drawing.y(n)+'H'+(width-9)" :stroke="n===0?'#d5c5ba':'#e9dfd8'" stroke-dasharray="4 5"/>
        </g>
        <template v-if="!candles">
          <path :d="drawing.fill" fill="url(#pinkFill)"/>
          <path :d="drawing.curve" fill="none" stroke="#ef4458" stroke-width="3.2" stroke-linecap="round"/>
          <template v-if="drawing.dots.length<=32">
            <circle v-for="p in drawing.dots" :key="p.i" :cx="p.x" :cy="drawing.y(p.close)" r="3.8" stroke="#f05264" stroke-width="2.5" fill="#fff"/>
          </template>
        </template>
        <template v-else>
          <g v-for="p in drawing.dots" :key="p.i" :fill="p.color" :stroke="p.color">
            <line :x1="p.x" :x2="p.x" :y1="drawing.y(p.high)" :y2="drawing.y(p.low)" stroke-width="1.7"/>
            <rect :x="p.x-drawing.body/2" :width="drawing.body" :y="drawing.y(Math.max(p.close,p.open))-1"
              :height="2+Math.abs(drawing.y(p.close)-drawing.y(p.open))" rx="1.4"/>
          </g>
          <g fill="none" stroke-width="1.6" clip-path="url(#plot)">
            <path :d="drawing.ma5" stroke="#da8b12"/><path :d="drawing.ma10" stroke="#8371bf"/>
          </g>
        </template>
        <g v-if="mark">
          <path :d="'M'+mark.x+' '+mark.y+' V229'" stroke="#f27a86" stroke-dasharray="3 4"/>
          <circle :cx="mark.x" :cy="mark.y" r="6" stroke="#fff" stroke-width="2.5" fill="#e83b50"/>
          <path :transform="'translate('+mark.x+' '+(mark.y-19)+')'" d="M0 7C-19 -4 -5 -13 0 -6C6 -13 18 -4 0 7" fill="#f3465a"/>
        </g>
        <rect v-for="p in drawing.dots" :key="'v'+p.i" class="volume-bar" :x="p.x-drawing.body/2"
          :y="232-Math.max(2,p.volume*23/drawing.maxVolume)" :height="Math.max(2,p.volume*23/drawing.maxVolume)"
          :width="drawing.body" rx="2" :fill="p.color"><title>{{reportText(p.title,en)}} · {{volumeText(p.volume)}}</title></rect>
        <text v-for="p in drawing.ticks" :key="p.x" :x="p.x" y="251" text-anchor="middle" fill="#826e69">{{ p.short }}</text>
      </svg>
    </div>
    <div v-if="total>1" class="row zoom" role="group" :aria-label="t('图表缩放','Chart zoom')">
      <span class="small extent">{{ start+1 }}–{{ end }} / {{ total }} {{ days ? t('天','days') : t('段','points') }}</span>
      <input v-if="limit" type="range" :aria-label="t('平移图表','Pan chart')" v-model.number="offset" min="0" :max="total-count"/>
      <span v-else class="small hint">{{t('滚轮缩放 · 按住左右拖动','Scroll to zoom · Drag to pan')}}</span>
      <div class="row scale">
        <button :aria-label="t('缩小','Zoom out')" :title="t('缩小','Zoom out')" :disabled="!limit" @click="zoom(false)">−</button>
        <button :aria-label="t('放大','Zoom in')" :title="t('放大','Zoom in')" :disabled="count<=minimum" @click="zoom(true)">+</button>
        <button class="reset" :disabled="!limit" @click="reset">{{t('看全部','Show all')}}</button>
      </div>
    </div>
    <div class="readout row">
      <button :aria-label="t('前一个点','Previous point')" :disabled="focus<=0" @click="emit('select',focus-1)"><Icon name="next" class="back"/></button>
      <span>{{ pointLabel }} · {{t('累计','Total')}} <b>{{ signed(current.close) }}</b> · {{ volumeText(current.volume) }}</span>
      <button :aria-label="t('后一个点','Next point')" :disabled="focus>=total-1" @click="emit('select',focus+1)"><Icon name="next"/></button>
    </div>
    <p v-if="candles" class="small candle-values">
      <span>{{t('开','Open')}} {{ current.open }}</span><span>{{t('高','High')}} {{ current.high }}</span>
      <span>{{t('低','Low')}} {{ current.low }}</span><span>{{t('收','Close')}} {{ current.close }}</span>
      <span style="color:#9f6208">━ {{t('5 段均线','5-point average')}}</span><span style="color:#7860a1">━ {{t('10 段均线','10-point average')}}</span>
    </p>
    <div class="volume-legend small">
      <span>{{t('柱高为已评分条数','Bar height shows messages scored')}}</span>
      <span v-for="m in movement" :key="m.title"><i :style="{backgroundColor:m.color}"/>{{reportText(m.title,en)}}</span>
    </div>
    <p v-if="en" class="small">Scores add up {{days?'day by day':'as the chat goes on'}}. {{drawing.size>1?'Zoom in to separate grouped points.':'Select a point to revisit the conversation.'}}</p>
    <p v-else class="small">按{{ days ? '聊天日' : '消息顺序' }}累计，{{ drawing.size>1 ? '相邻点已合并，可放大。' : '点一点，回看当时的对话。' }}</p>
  </section>
</template>

<style scoped>
.chart-area{touch-action:pan-y pinch-zoom;user-select:none;-webkit-user-select:none}
.movable{cursor:grab}.dragging{cursor:grabbing}
.zoom{justify-content:space-between;gap:10px;margin-top:6px}
.zoom input{min-width:0;cursor:ew-resize}
.extent{font-variant-numeric:tabular-nums}
.readout{text-align:center}
.scale{gap:4px}
.scale button{height:34px;min-height:34px;min-width:36px;color:var(--deep);font-size:20px;background:#fff3ef;border-radius:10px}
.scale .reset{padding:0 10px;font-size:13px}
.scale button:disabled{color:var(--muted);background:#f6f2ef;opacity:.75}
.scale button:hover:not(:disabled){background:#ffe2db}
@media(max-width:960px),(pointer:coarse){.hint{display:none}.scale button{min-height:40px}}
@media(max-width:460px){.zoom input{display:none}.zoom{flex-wrap:wrap;gap:4px}.extent{font-size:12px}
  .segment:lang(en) button{padding:0 10px}
  .scale:lang(en) .reset{padding:0 7px}
  .volume-legend:lang(en) span:first-child{width:100%}
}
.volume-legend,.candle-values{display:flex;align-items:center;flex-wrap:wrap;gap:2px 12px;margin:4px 0}
.volume-legend span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.volume-legend i{width:9px;height:9px;border-radius:2px}
</style>
