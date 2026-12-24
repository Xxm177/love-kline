<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import Icon from './Icon.vue'
import { direction, displayBars, mergeBars, movement, signed, type Bar } from '../report'
const props = defineProps<{bars:Bar[]; days:boolean; active:number}>()
const emit = defineEmits<{select:[index:number]}>()
const box = ref<HTMLElement>()
const chart = ref<SVGSVGElement>()
const width = ref(640)
const candles = ref(false)
const hovered = ref(-1)
const limit = ref(0)
const offset = ref(0)
const count = computed(() => limit.value || props.bars.length)
const start = computed(() => limit.value ? offset.value : 0)
const plotted = computed(() => displayBars(props.bars))
const data = computed(() => plotted.value.slice(start.value, start.value + count.value))
const current = computed(() => plotted.value[hovered.value < 0 ? props.active : hovered.value])
const observer = new ResizeObserver(([e]) => { width.value = Math.max(245, Math.floor(e.contentRect.width)) })
onMounted(() => { if (box.value) observer.observe(box.value) })
onUnmounted(() => observer.disconnect())
watch(() => props.bars, () => { hovered.value = -1; limit.value = 0; offset.value = 0 })
watch(() => props.active, n => {
  if (n < start.value || n >= start.value + count.value) offset.value = Math.max(0,n-count.value+1)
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
  const i = (hovered.value < 0 ? props.active : hovered.value) - start.value
  if (i<0 || i>=data.value.length) return null
  return {x:drawing.value.x(i), y:drawing.value.y(data.value[i].close)}
})
function nearest(e: MouseEvent) {
  const r = chart.value!.getBoundingClientRect()
  const ratio = ((e.clientX-r.left)*width.value/r.width - drawing.value.left)/(width.value-drawing.value.left-20)
  return start.value + Math.min(data.value.length-1, Math.max(0, Math.floor(ratio*data.value.length)))
}
function zoom() {
  limit.value = limit.value ? 0 : 30
  offset.value = Math.max(0, Math.min(props.active-15, props.bars.length-30))
}
function imageSource() {
  return new XMLSerializer().serializeToString(chart.value!)
}
defineExpose({imageSource})
</script>

<template>
  <section class="paper chart-panel">
    <div class="row between">
      <h2 class="section-title"><Icon name="chart"/>心动走势</h2>
      <div class="segment">
        <button :aria-pressed="!candles" @click="candles=false">曲线</button>
        <button :aria-pressed="candles" @click="candles=true">K 线</button>
      </div>
    </div>
    <div ref="box" class="chart-area">
      <svg ref="chart" xmlns="http://www.w3.org/2000/svg" role="img" :aria-label="'累计走势。' + current.label + '，累计 ' + current.close"
        :viewBox="'0 0 '+width+' 260'" font-family="Arial, sans-serif" font-size="12" width="100%" height="260"
        @click="emit('select', nearest($event))" @mousemove="hovered=nearest($event)" @mouseleave="hovered=-1">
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
          :width="drawing.body" rx="2" :fill="p.color"><title>{{p.title}} · {{p.volume}} 条</title></rect>
        <text v-for="p in drawing.ticks" :key="p.x" :x="p.x" y="251" text-anchor="middle" fill="#826e69">{{ p.short }}</text>
      </svg>
    </div>
    <div v-if="bars.length>36" class="row zoom">
      <button class="link" @click="zoom">{{ limit ? '看全部' : '放大看 30 段' }}</button>
      <input v-if="limit" type="range" aria-label="平移图表" v-model.number="offset" min="0" :max="bars.length-limit"/>
    </div>
    <div class="readout row">
      <button aria-label="前一个点" :disabled="active<=0" @click="emit('select',active-1)"><Icon name="next" class="back"/></button>
      <span>{{ current.label }} · 累计 <b>{{ signed(current.close) }}</b> · {{ current.volume }} 条</span>
      <button aria-label="后一个点" :disabled="active>=bars.length-1" @click="emit('select',active+1)"><Icon name="next"/></button>
    </div>
    <p v-if="candles" class="small">开 {{ current.open }}　高 {{ current.high }}　低 {{ current.low }}　收 {{ current.close }}　<span style="color:#9f6208">━ 5 段均线</span>　<span style="color:#7860a1">━ 10 段均线</span></p>
    <div class="volume-legend small">
      <span>柱高为已评分条数</span>
      <span v-for="m in movement" :key="m.title"><i :style="{backgroundColor:m.color}"/>{{m.title}}</span>
    </div>
    <p class="small">按{{ days ? '聊天日' : '消息顺序' }}累计，{{ drawing.size>1 ? '相邻点已合并，可放大。' : '点一点，回看当时的对话。' }}</p>
  </section>
</template>

<style scoped>
.volume-legend{display:flex;align-items:center;flex-wrap:wrap;gap:2px 12px;margin:4px 0}
.volume-legend span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.volume-legend i{width:9px;height:9px;border-radius:2px}
</style>
