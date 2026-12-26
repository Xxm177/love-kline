import type { Row } from './local'

export interface Bar {
  label: string
  short: string
  open: number
  close: number
  high: number
  low: number
  volume: number
  favorite: number
}
export const movement = {
  up: { color:'#ee5266', title:'升温' },
  down: { color:'#19897d', title:'降温' },
  flat: { color:'#918a91', title:'持平' },
}
export function direction(bar: Bar) {
  return bar.close > bar.open ? movement.up : bar.close < bar.open ? movement.down : movement.flat
}

// Single-message candles show the change from the previous cumulative value.
// Do this before slicing a zoom window and leave the original daily OHLC intact.
export function displayBars(bars: Bar[]) {
  return bars.map((bar, i) => {
    if (bar.volume !== 1) return bar
    const open = bars[i - 1]?.close ?? 0
    return { ...bar, open, high:Math.max(open,bar.high), low:Math.min(open,bar.low) }
  })
}

export function mergeBars(part: Bar[]) {
  const item = { ...part[0], close:part.at(-1)!.close }
  for (let i=1; i<part.length; i++) {
    item.high = Math.max(item.high,part[i].high)
    item.low = Math.min(item.low,part[i].low)
    item.volume += part[i].volume
  }
  return item
}
export const signed = (n: number) => n > 0 ? '+' + n : String(n)
export function summarize(rows: Row[]) {
  const counts = new Map<string, number>()
  const speakers = new Map<string, number>()
  let positive = 0, negative = 0, skipped = 0, total = 0
  const days = rows[0].time && rows[0].time.slice(0,10) !== rows.at(-1)!.time.slice(0,10)
  const stride = Math.max(1, Math.ceil(rows.length / 120))
  const bars: Bar[] = []
  const favorites: number[] = []
  let laughs = 0, streak = 0, longest = 0
  let lastDay = -Infinity
  let best = -Infinity
  let last = ''
  rows.forEach((row, i) => {
    const { sender, score, time, dimension } = row
    if (sender) speakers.set(sender, (speakers.get(sender) || 0) + 1)
    if (/哈{2,}|嘻嘻|笑死|😂|🤣|\b(?:(?:ha){2,}h?|lol+|lmao|rofl)\b/i.test(row.message)) laughs++
    if (score === null) { skipped++; return }
    total += score
    if (score > 0) positive++
    if (score < 0) negative++
    counts.set(dimension, (counts.get(dimension) || 0) + 1)
    if (score > best) {
      best = score
      favorites.unshift(i)
    } else if (score > 0) favorites.push(i)
    const start = Math.floor(i / stride) * stride
    const end = Math.min(start + stride, rows.length)
    const key = days ? time.slice(0, 10) : String(start)
    if (key !== last) {
      if (days) {
        const date = Date.parse(key)
        streak = date - lastDay === 86400000 ? streak + 1 : 1
        longest = Math.max(longest, streak)
        lastDay = date
      }
      const short = days ? key.slice(5).replace('-', '/') : String(end)
      const label = days ? key : '第 ' + (stride > 1 ? (start + 1) + '–' : '') + end + ' 条'
      bars.push({label, short, open:total, high:total, low:total, close:total, volume:0, favorite:i})
      last = key
    }
    const bar = bars[bars.length - 1]
    bar.high = Math.max(bar.high, total)
    bar.low = Math.min(bar.low, total)
    bar.close = total
    bar.volume++
    if (score > rows[bar.favorite].score!) bar.favorite = i
  })
  const scored = rows.length - skipped
  const dims = [...counts].sort((a,b) => b[1] - a[1])
  const lead = dims.find(([name]) => name !== '中性')?.[0] || ''
  const titles: Record<string, string> = { '亲密':'直球心动派', '关心':'日常投喂派', '幽默':'快乐接梗王', '赞美':'夸夸搭子', '承诺':'浪漫行动派', '支持':'彼此的充电站', '分享':'碎碎念搭子', '理解':'温柔倾听派' }
  const title = negative > positive ? '有点小波澜' : negative > 0 && positive > 0 && negative >= positive / 2
    ? '晴雨交替的日常' : (positive + negative) * 3 < scored ? '细水长流派' : titles[lead] || '日常放映中'
  const fact = longest >= 3 ? '最长连续聊了 '+longest+' 天，日历上都能连成线了。'
    : laughs >= 2 ? '翻了翻聊天，找到了 '+laughs+' 句带笑声的消息。'
    : (counts.get('关心')||0) >= 2 ? '藏在日常里的关心，被发现了 '+counts.get('关心')+' 次。'
    : '聊天里的小情绪，留作纪念就好。'
  return {
    positive, negative, neutral:scored-positive-negative, scored, missing:skipped, total,
    days: !!days, bars, dims, title, fact,
    favorites: favorites.filter(i => rows[i].score! > 0),
    speakers:[...speakers].sort((a,b) => b[1] - a[1]),
  }
}
export type Summary = ReturnType<typeof summarize>
