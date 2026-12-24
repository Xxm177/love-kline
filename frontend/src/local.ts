export type Chat = { time: string; sender: string; message: string }
export type Score = { score: number | null; dimension: string; reason: string }
export type Row = Chat & Score

const MAX_MESSAGES = 200_000

export function decodeChat(data: ArrayBuffer): string {
  if (data.byteLength > 10 * 1024 * 1024) {
    throw new Error('文件超过 10 MB，分成几个小文件再试试。')
  }
  const bytes = new Uint8Array(data)
  const encodings = bytes[0] === 0xff && bytes[1] === 0xfe ? ['utf-16le']
    : bytes[0] === 0xfe && bytes[1] === 0xff ? ['utf-16be']
      : ['utf-8', 'gb18030']
  for (const encoding of encodings) {
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(data)
      if (!/[\x00-\x08\x0e-\x1f]/.test(text)) return text
    } catch {
      // Another encoding may still decode all the bytes without replacement.
    }
  }
  throw new Error('读不懂这个文件，请另存为 UTF-8 格式的 TXT，或直接粘贴聊天内容。')
}

const calendar = String.raw`(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2})日?`
const stamp = String.raw`${calendar}\s+(\d{1,2}):(\d{2})(?::(\d{2}))?`
const timeFirst = new RegExp(String.raw`^[【\[]?${stamp}(?:[】\]]\s*|\s+)([^：:]{1,128}?)(?:[：:](.*))?$`)
const nameFirst = new RegExp(String.raw`^([^：:]{1,128}?)\s+${stamp}(?:[：:](.*))?$`)
// Detect broken timestamps before trying the unstructured paste format.
const datedLine = /^(?:[^：:]{1,128}\s)?[【\[]?\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}/
const dayHeading = new RegExp(String.raw`^[-—─_=–]*\s*${calendar}(?:\s*[（(]?(?:星期|周)[一二三四五六日天][）)]?)?\s*[-—─_=–]*$`)
const forwardedTitle = /^(?:以下是[^：:]{0,160}|[^：:]{1,64}(?:和|与|&)[^：:]{1,64}的|微信|QQ)?聊天记录(?:如下)?(?:[，,]请查收)?[：:。.]?$/
const divider = /^[-—─_=–]{3,}$/
const timestampOnly = new RegExp('^' + stamp + '$')

// Delay one physical line so a separate WeChat name and timestamp become
// one header before either can be treated as a message or preamble.
function* chatLines(text: string): Generator<string> {
  let previous: string | undefined
  for (const [raw] of text.matchAll(/[^\r\n\u2028\u2029]*(?:\r\n?|[\n\u2028\u2029]|$)/g)) {
    const line = raw.trim()
    if (previous && /^\d{4}/.test(line) && previous.length <= 129) {
      const time = line.replaceAll('：', ':')
      const sender = previous.replace(/[：:]$/, '').trim()
      if (timestampOnly.test(time) && sender && !/[：:]/.test(sender) &&
          !datedLine.test(sender) && !divider.test(sender) && !forwardedTitle.test(sender)) {
        yield sender + ' ' + time
        previous = undefined
        continue
      }
    }
    if (previous !== undefined) yield previous
    previous = line
  }
  if (previous !== undefined) yield previous
}

function calendarDate(date: string): string {
  const [year, month, day] = date.split(/[-/.年月]/).map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (year < 1 || !month || month > 12 || !day || day > days[month]) return ''
  return [date.slice(0, 4), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
}

function parseHeader(line: string): Chat | null {
  const first = timeFirst.exec(line)
  const second = first ? null : nameFirst.exec(line)
  if (!first && !second) return null
  const [date, hour, minute, seconds] = first ? first.slice(1) : second!.slice(2)
  const sender = (first ? first[5] : second![1]).trim()
  const ymd = calendarDate(date)
  if (!sender || !ymd || +hour > 23 || +minute > 59 || Number(seconds ?? 0) > 59) return null
  const time = ymd + ' ' + hour.padStart(2, '0') + ':' + minute + (seconds ? ':' + seconds : '')
  return { time, sender, message: (first ?? second!)[6]?.trim() ?? '' }
}

function sortableTime({ time }: Chat) {
  return time.length === 16 ? time + ':00' : time
}

// A clock without a date is a separator, not evidence for a particular day.
const clock = String.raw`(?:今天|昨天|前天|星期[一二三四五六日天])?\s{0,6}(?:凌晨|早上|上午|中午|下午|晚上)?\s{0,6}(?:[01]?\d|2[0-3])[:：][0-5]\d(?::[0-5]\d)?`
const clockPrefix = new RegExp(String.raw`^(?:[【\[]${clock}[】\]]|${clock}(?:\s+|$))`)
const nameClock = new RegExp(String.raw`^([^：:]{1,64}?)(?:\s|[：:])(${clock})(?:[：:](.*))?$`)

function combineTime(day: string, clockText: string): string {
  if (!day || !clockText) return ''
  const parts = /(\d{1,2})[:：](\d{2})(:\d{2})?/.exec(clockText)
  if (!parts) return ''
  let hour = +parts[1]
  if (hour < 12 && /下午|晚上/.test(clockText)) hour += 12
  if (hour === 12 && /凌晨|上午/.test(clockText)) hour = 0
  return day + ' ' + String(hour).padStart(2, '0') + ':' + parts[2] + (parts[3] ?? '')
}

function parsePasteLine(line: string, day: string): Chat | null {
  const prefix = clockPrefix.exec(line)?.[0] ?? ''
  const content = line.slice(prefix.length).trim()
  if (!content) return null
  const header = nameClock.exec(content)
  if (header) return { time: combineTime(day, header[2]), sender: header[1].trim(), message: header[3]?.trim() ?? '' }
  const time = combineTime(day, prefix)
  const inline = /^([^：:]{1,64})[：:](?!\/\/)(.*)$/.exec(content)
  if (inline && !/^\d{1,2}$/.test(inline[1])) {
    return { time, sender: inline[1].trim(), message: inline[2].trim() }
  }
  return { time, sender: '', message: content }
}

export function parseChat(text: string): { messages: Chat[]; skipped: number; undated: boolean } {
  const messages: Chat[] = []
  let skipped = 0
  let exportMode = false
  let forwarded = false
  let day = ''
  let pending: Chat | null = null
  const parts: string[] = []

  function add(row: Chat) {
    if (messages.length >= MAX_MESSAGES) throw new Error('一次最多看 20 万条消息，请分段导入。')
    messages.push(row)
  }
  function finishBody() {
    if (!pending) return
    if (parts.length) add({ ...pending, message: parts.join('\n') })
    else skipped++
    pending = null
    parts.length = 0
  }

  for (const line of chatLines(text)) {
    if (!line || divider.test(line)) {
      finishBody()
      continue
    }
    if (forwardedTitle.test(line)) {
      finishBody()
      if (line === '聊天记录') skipped++
      day = ''
      forwarded = true
      exportMode = false
      continue
    }
    const heading = dayHeading.exec(line)
    if (heading) {
      finishBody()
      day = calendarDate(heading[1])
      forwarded = true
      // A malformed heading must not borrow the previous section's date.
      exportMode = !day
      if (!day) skipped++
    } else if (datedLine.test(line)) {
      finishBody()
      if (!exportMode && !forwarded) {
        // Once we see timestamps, leading text is a preamble rather than a chat.
        skipped += messages.length
        messages.length = 0
      }
      exportMode = true
      day = ''
      const entry = parseHeader(line)
      if (!entry) skipped++
      else if (entry.message) add(entry)
      else pending = entry
    } else if (!exportMode) {
      const entry = parsePasteLine(line, day)
      if (!entry) {
        if (parts.length) finishBody()
      } else if (pending && !entry.sender && (!parts.length || !clockPrefix.test(line))) {
        parts.push(entry.message)
      } else {
        finishBody()
        if (entry.message) add(entry)
        else pending = entry
      }
    } else if (pending) {
      parts.push(line)
    } else {
      skipped++
    }
  }
  finishBody()
  const undated = messages.length ? messages.some(row => !row.time) : !exportMode
  if (undated) {
    // Keep mixed pastes in source order. A made-up time would reorder the AI request.
    for (const row of messages) row.time = ''
  } else {
    messages.sort((a, b) => {
      const left = sortableTime(a)
      const right = sortableTime(b)
      return left < right ? -1 : left > right ? 1 : 0
    })
  }
  return { messages, skipped, undated }
}

// First matching cue wins. Avoid inflating a score for repeated words or emoji.
type Cue = [pattern: RegExp, score: number, dimension: string, reason: string]
const cues: Cue[] = [
  [/不想你(?:担心|难过|着急|失望|生气|太累)|别担心|别害怕|我陪着你/, 3, '支持', '想让对方安心'],
  [/分手吧|我们分手|再也不想见|滚开|滚蛋|去死|^滚[！!。]*$/, -5, '冲突', '有强烈的拒绝或攻击用语'],
  [/讨厌你|恨你|你有病|你烦不烦|烦死你|你怎么总是|你根本不|你从来不|受够你|我生你气|我生气了|你太过分|你闭嘴|😡|🤬/, -3, '冲突', '听起来有些生气或埋怨'],
  [/(?:不再|不太|不|没那么|从没)(?:爱你|喜欢你|在乎你|想理你)|别再联系|别来烦我|不要联系|别理我|懒得理你|不想跟你说/, -4, '冷漠', '有疏远或拒绝交流的表达'],
  [/关我什么事|关你什么事|随便你|随你便|你爱咋|不关我事|无所谓了|不想聊了|^呵呵[。！!]*$/, -2, '冷漠', '像是要结束话题'],
  [/我爱你|最爱你|爱你一辈子|好喜欢你|\bi love you\b/i, 5, '亲密', '直接说出了爱意'],
  [/喜欢你|爱你|好想你|想死你了|想你啦|想你了|想你[呀哦啊！!。~～]|想你$|想见你|亲亲|抱抱|贴贴|么么|亲爱的|宝贝|想抱你|想和你在一起|💗|💕|💖|❤|🥰|😘|🫂/, 4, '亲密', '有想念或亲昵的表达'],
  [/我保证|我答应|说好了|一言为定|拉钩|拉勾|一定会去|一定陪你|一直陪你|我会一直|我去接你|我们约好/, 3, '承诺', '说到了一个约定'],
  [/有我在|我在呢|我陪你|我来帮|我帮你|我支持你|我相信你|你可以的|你一定行|你能行|加油|我挺你|你还有我|慢慢来|💪/, 3, '支持', '听起来在鼓励或提供帮助'],
  [/我懂你|我能理解|我理解你|我明白你的|我在听|能体会|是我不好|我错了|对不起|抱歉|没关系|没事的|不怪你|辛苦了/, 2, '理解', '有体谅、安慰或道歉的表达'],
  [/你真好|有你真好|你好棒|好厉害|真厉害|太厉害|你很棒|你最棒|真棒|太棒|好棒|好看|漂亮|好可爱|太可爱|真可爱|好帅|好美|太牛了|谢谢你|多亏你|厉害了|👍/, 3, '赞美', '有夸奖或感谢的话'],
  [/(?:你先|你要|记得|要不|要不要|好好|的话)(?:休息|午休|歇一会)|好些了?吗|还疼吗/, 2, '关心', '在询问对方的状态或提醒休息'],
  [/吃饭了吗|吃了吗|吃了没|吃饭没|记得吃|好好吃饭|照顾好|多喝水|多喝热水|早点睡|早点休息|别熬夜|注意安全|到家了?吗|到家了?没|到家说|路上小心|记得带伞|别着凉|多穿点|还好吗|好点了?吗|累不累|担心你|心疼你|摸摸头|辛苦啦/, 3, '关心', '注意到了对方的日常或感受'],
  [/哈{2,}|嘿嘿|嘻嘻|笑死|笑哭|好好笑|逗你|笑疯了|🤣|😂|😆|\[捂脸\]|\[偷笑\]/, 2, '幽默', '有笑声或打趣的语气'],
  [/早安|晚安|早上好|好梦|午安|晚上好|睡个好觉|节日快乐|生日快乐|新年快乐|^早[呀啊～~！!]*$/, 1, '关心', '有一句问候或祝福'],
  [/分享|给你看|发给你看|你猜|我跟你说|我和你说|告诉你|我今天|我刚刚|我刚才|我发现|我看到|我拍了|一起去|一起吃|一起看|要不要一起|我们去|咱们去/, 1, '分享', '提到了日常见闻或邀请'],
]

function interpret(message: string): Score {
  for (const [pattern, score, dimension, reason] of cues) {
    const match = pattern.exec(message)
    if (!match) continue
    const before = message.slice(Math.max(0, match.index - 8), match.index)
    if (/(?:不|从不|没|没有|并非|不是|别|不要|不再|不想|不太|不怎么|不喜欢|不觉得|算不上|不算|不能|不够|不许|不愿|不敢|不像|不愿意|别说|别再|没那么|不是真的)\s*$/.test(before)) {
      return { score: 0, dimension: '中性', reason: '有否定语气，需要联系上下文' }
    }
    return { score, dimension, reason }
  }
  return { score: 0, dimension: '中性', reason: '没读到明显的语气线索' }
}

export function scoreLocal(messages: Chat[]): Row[] {
  return messages.map(message => ({ ...message, ...interpret(message.message) }))
}

/** Best effort only. Sender aliases and review of the actual payload belong in the UI. */
export function maskText(text: string): string {
  return text
    .replace(/(?:https?:\/\/|www\.)[^\s，。！；]+/gi, '[链接]')
    .replace(/[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,253}\.[a-z]{2,63}/gi, '[邮箱]')
    .replace(/(?:微信号?|微[信X]|weixin|wx|vx|QQ)(?:号|id)?[ \t：:是为]*[a-z0-9_-]{4,}|wxid_[a-z0-9_-]+/gi, '[账号]')
    .replace(/@[^\s，。！？、]{1,64}/g, '[昵称]')
    .replace(/\d{17}[\dXx]/g, '[证件号]')
    .replace(/(?:\+?86[ -]?)?1[3-9]\d(?:[ -]?\d){8}|0\d{2,3}[ -]?\d{7,8}/g, '[电话]')
    .replace(/\d(?:[ -]?\d){6,}/g, '[号码]')
    .replace(/(?:地址|寄到|住在|我家在|收货地|送到)[^\n\r。！？]*/g, '[地址]')
    .replace(/[\u4e00-\u9fff\da-z]{1,40}(?:路|街道?|巷|弄|小区|大道|村|胡同) *\d{1,6}[^\n\r。！？]*/gi, '[地址]')
}
