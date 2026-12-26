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

// Translate the app's own labels only. Message text and sender names stay intact.
const englishLabels = new Map([
  ['升温','Warmer'], ['降温','Cooler'], ['持平','Flat'],
  ['亲密','Affection'], ['关心','Care'], ['幽默','Humor'], ['赞美','Praise'],
  ['承诺','Promises'], ['支持','Support'], ['分享','Sharing'], ['理解','Empathy'],
  ['冲突','Conflict'], ['冷漠','Distance'], ['中性','Neutral'],
  ['想让对方安心','Offers reassurance'],
  ['有强烈的拒绝或攻击用语','Sounds harsh or strongly rejecting'],
  ['听起来有些生气或埋怨','Sounds angry or frustrated'],
  ['有疏远或拒绝交流的表达','Asks for space or turns down contact'],
  ['像是要结束话题','Sounds ready to end the conversation'],
  ['直接说出了爱意','Expresses love openly'],
  ['有想念或亲昵的表达','Expresses affection or longing'],
  ['说到了一个约定','Mentions a plan or a promise'],
  ['听起来在鼓励或提供帮助','Offers help or encouragement'],
  ['有体谅、安慰或道歉的表达','Shows empathy, offers comfort or apologizes'],
  ['有夸奖或感谢的话','Gives a compliment or says thanks'],
  ['在询问对方的状态或提醒休息','Checks in or suggests taking a break'],
  ['在意对方的状态或安全','Shows concern for someone’s well-being'],
  ['注意到了对方的日常或感受','Shows care for the other person’s day or feelings'],
  ['有笑声或打趣的语气','Sounds playful or includes laughter'],
  ['有一句问候或祝福','Shares a greeting or good wishes'],
  ['提到了日常见闻或邀请','Shares a moment or suggests a plan'],
  ['图片文件名，不判断语气','Image filename. No tone assigned.'],
  ['有否定语气，需要联系上下文','A negative phrase needs more context'],
  ['没读到明显的语气线索','No clear tone cues'],
])
export function reportText(text:string, english:boolean) {
  return english ? englishLabels.get(text) ?? text : text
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
  // Keep both versions on one summary so changing language doesn't rebuild the
  // bars, reset the zoom window or score a large conversation twice.
  const titles: Record<string, [string,string]> = {
    '亲密':['直球心动派','Hearts on sleeves'], '关心':['日常投喂派','Little acts of care'],
    '幽默':['快乐接梗王','Inside jokes'], '赞美':['夸夸搭子','Mutual fans'],
    '承诺':['浪漫行动派','Pinky promises'], '支持':['彼此的充电站','A cheering squad'],
    '分享':['碎碎念搭子','Every little detail'], '理解':['温柔倾听派','Listening closely'],
  }
  const [title, titleEn] = negative > positive ? ['有点小波澜','A few ripples'] : negative > 0 && positive > 0 && negative >= positive / 2
    ? ['晴雨交替的日常','Sun and showers'] : (positive + negative) * 3 < scored ? ['细水长流派','Slow and steady'] : titles[lead] || ['日常放映中','Everyday moments']
  const [fact, factEn] = longest >= 3 ? ['最长连续聊了 '+longest+' 天，日历上都能连成线了。','Your longest streak was '+longest+' days in a row.']
    : laughs >= 2 ? ['翻了翻聊天，找到了 '+laughs+' 句带笑声的消息。','Laughter popped up in '+laughs+' messages.']
    : (counts.get('关心')||0) >= 2 ? ['藏在日常里的关心，被发现了 '+counts.get('关心')+' 次。','There were '+counts.get('关心')+' little signs of care in this chat.']
    : ['聊天里的小情绪，留作纪念就好。','A little snapshot of the mood in your chat.']
  return {
    positive, negative, neutral:scored-positive-negative, scored, missing:skipped, total,
    days: !!days, bars, dims, title, titleEn, fact, factEn,
    favorites: favorites.filter(i => rows[i].score! > 0),
    speakers:[...speakers].sort((a,b) => b[1] - a[1]),
  }
}
export type Summary = ReturnType<typeof summarize>
