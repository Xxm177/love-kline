import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeChat, maskText, parseChat, scoreLocal } from '../src/local.ts'
import { example } from '../src/examples.ts'

test('reads UTF-8 BOM, Windows UTF-16, GBK and rejects binary or oversized files', () => {
  assert.equal(decodeChat(new TextEncoder().encode('\uFEFF早安').buffer), '早安')
  assert.equal(decodeChat(Uint8Array.of(0xff, 0xfe, 0xe9, 0x65, 0x89, 0x5b).buffer), '早安')
  assert.equal(decodeChat(Uint8Array.of(0xc4, 0xe3, 0xba, 0xc3).buffer), '你好')
  assert.throws(() => decodeChat(Uint8Array.of(0, 1, 2).buffer), /UTF-8/)
  assert.throws(() => decodeChat(new ArrayBuffer(10 * 1024 * 1024 + 1)), /10 MB/)
})

test('mixes the three export formats, preserving multiline content and counting bad lines', () => {
  const chat = parseChat(
    '\uFEFF2026-05-04 8:01 小明：早安\r\n\r\n' +
    '这一行无法识别\n' +
    '小 红  2026/5/4 08:03\n吃过早饭了吗\n记得带伞！\n' +
    '2026-05-04 08:04:00 小明\n嗯嗯\n\n' +
    '小 红 2026-05-05 08:01\n'
  )
  assert.deepEqual(chat, {
    messages: [
      { time: '2026-05-04 08:01', sender: '小明', message: '早安' },
      { time: '2026-05-04 08:03', sender: '小 红', message: '吃过早饭了吗\n记得带伞！' },
      { time: '2026-05-04 08:04:00', sender: '小明', message: '嗯嗯' },
    ],
    skipped: 2, undated: false,
  })
})

test('sorts by real date and keeps equal times stable with optional seconds', () => {
  const { messages, skipped } = parseChat([
    '2024-03-01 9:08 甲：E',
    '2024-02-29 10:00 乙：D',
    '2024-02-29 09:45:00 甲：A',
    '2024-02-29 9:45 乙：B',
    '2024-02-29 09:45:01 甲：C',
  ].join('\n'))
  assert.equal(skipped, 0)
  assert.equal(messages.map(m => m.message).join(''), 'ABCDE')
})

test('invalid dates never silently turn into undated messages', () => {
  const text = [
    '聊天记录',
    '2023-02-29 01:02 甲：A',
    '乙 2024/4/31 12:32',
    'B',
    '2026-05-01 24:00 甲：C',
    '2026-05-01 12:00:60 甲：D',
    '2026-05-01 12:60 甲：E',
    '0000-04-11 12:00 甲：F',
  ]
  assert.deepEqual(parseChat(text.join('\n')), { messages: [], undated: false, skipped: text.length })
  assert.deepEqual(parseChat(' \r\n '), { messages: [], undated: true, skipped: 0 })
})

test('one-line, unlabelled and clock-only pastes need no invented dates', () => {
  const result = parseChat(
    '昨天 下午 6:30\n9:05 小红：要不要一起散步？\n[9:06] 小明: 好呀\n' +
    '9:07 走吧\n9:08\n到楼下了\nhttps://example.com/a:b'
  )
  assert.deepEqual(result, {
    messages: [
      { time: '', sender: '小红', message: '要不要一起散步？' },
      { time: '', sender: '小明', message: '好呀' },
      { time: '', sender: '', message: '走吧' },
      { time: '', sender: '', message: '到楼下了' },
      { time: '', sender: '', message: 'https://example.com/a:b' },
    ],
    skipped: 0, undated: true,
  })
})

test('WeChat-style copied names and clocks above the message work without blank lines', () => {
  const { messages, skipped } = parseChat(
    '阿狸: \n我出发啦\n一会儿见\n小熊：\n我也出发了\n' +
    '阿狸  9:15\n等你～\n\n小熊：上午 9:16\n到啦！\n阿狸：看见你了'
  )
  assert.deepEqual(messages.map(m => [m.sender, m.message]), [
    ['阿狸', '我出发啦\n一会儿见'], ['小熊', '我也出发了'], ['阿狸', '等你～'],
    ['小熊', '到啦！'], ['阿狸', '看见你了'],
  ])
  assert.equal(skipped, 0)
})

test('WeChat nickname, Chinese timestamp and body on separate lines', () => {
  const blocks = [
    ['布丁', '2026年6月7日 9:16', '[动画表情]'],
    ['布丁', '2026年6月7日 9:15', '第一行', '还有一行'],
    ['小 圆', '2026年6月7日 09:16:00', '[动画表情] 收到'],
    ['布丁', '2026年6月7日 09:17', '[图片] 微信图片_01.jpg'],
  ]
  for (const separator of ['\r\n', '\r\n\r\n', '\r\n  \r\n']) {
    const text = '\ufeff' + blocks.map(lines=>lines.join('\r\n')).join(separator)
    const result = parseChat(text)
    assert.deepEqual(result, {messages:[
      {time:'2026-06-07 09:15',sender:'布丁',message:'第一行\n还有一行'},
      {time:'2026-06-07 09:16',sender:'布丁',message:'[动画表情]'},
      {time:'2026-06-07 09:16:00',sender:'小 圆',message:'[动画表情] 收到'},
      {time:'2026-06-07 09:17',sender:'布丁',message:'[图片] 微信图片_01.jpg'},
    ], skipped:0, undated:false})
  }
})

test('forwarded WeChat records use original authors, dates and bodies without counting the wrapper', () => {
  const first = '中转站\n2025年6月8日 21:40\n小 圆 2025年6月7日 9:18 明天见！'
  const second = '中转站\n2025年6月8日 21:40\n布丁\u00a02025年6月7日\u200b 9：16：30　要去看海吗？\n我带相机'
  const third = '中转站\n2025年6月8日 21:40\n小 圆 2025年6月7日 9:18 [动画表情] 好呀'
  for (const joiner of ['\n', '\n\n', '\n \n']) {
    const text = [first, second, third].join(joiner).replaceAll('\n', '\r\n')
    assert.deepEqual(parseChat(text), { messages: [
      {time:'2025-06-07 09:16:30',sender:'布丁',message:'要去看海吗？\n我带相机'},
      {time:'2025-06-07 09:18',sender:'小 圆',message:'明天见！'},
      {time:'2025-06-07 09:18',sender:'小 圆',message:'[动画表情] 好呀'},
    ], skipped:0, undated:false })
  }
})

test('one-line forwards can be nested and mix with regular split WeChat records', () => {
  const {messages, skipped} = parseChat([
    '传话筒 2025年5月8日 22:16 年糕 2025年5月7日 09:05 今天 10:30 见',
    '阿梨 2025年5月7日 09:06   太好了',
    '年糕\n2025年5月7日 09:07\n[图片] 照片.jpg',
    '年糕 2025年5月7日 09:08：新地址：https://example.org/a',
    '阿梨 2025年5月7日 09:09 小熊 2025年2月30日 11:00 日期例子',
  ].join('\n'))
  assert.equal(skipped,0)
  assert.deepEqual(messages.map(row=>[row.sender,row.time.slice(11),row.message]),[
    ['年糕','09:05','今天 10:30 见'],['阿梨','09:06','太好了'],['年糕','09:07','[图片] 照片.jpg'],
    ['年糕','09:08','新地址：https://example.org/a'],['阿梨','09:09','小熊 2025年2月30日 11:00 日期例子'],
  ])
})

test('split timestamps validate dates and allow adjacent inline exports', () => {
  const {messages,skipped} = parseChat('甲\n2026年2月29日 09:00\n不计入\n乙：\n2026年3月1日 9：05\n你好\n2026-03-01 9:05 甲：你先休息会儿')
  assert.equal(skipped,2)
  assert.deepEqual(messages.map(m=>[m.sender,m.message]),[['乙','你好'],['甲','你先休息会儿']])
  assert.equal(scoreLocal(messages)[1].dimension,'关心')
})

test('merged WeChat forwards use real dates across days and exclude titles and rules', () => {
  const result = parseChat([
    '以下是我和小红的聊天记录：',
    '————— 2025-5-21 —————',
    '我 9:05',
    '我今天有空',
    '去散步吗？',
    '10:05 小红：好呀！',
    '2025年5月20日 星期二',
    '小红 下午 3:50',
    '送你一束花',
    '我 15:51:30',
    '谢谢你',
    '——————————',
  ].join('\r\n'))
  assert.deepEqual(result, {
    messages: [
      { time: '2025-05-20 15:50', sender: '小红', message: '送你一束花' },
      { time: '2025-05-20 15:51:30', sender: '我', message: '谢谢你' },
      { time: '2025-05-21 09:05', sender: '我', message: '我今天有空\n去散步吗？' },
      { time: '2025-05-21 10:05', sender: '小红', message: '好呀！' },
    ],
    skipped: 0, undated: false,
  })
})

test('a date without clock times keeps the conversation in original order', () => {
  for (const heading of ['甲和乙的聊天记录如下', '以下是甲的聊天记录', '甲与乙的聊天记录如下，请查收。']) {
    const text = [heading, '--- 2025/5/20 ---', '甲：今天很开心', '乙：', '我也是', '------'].join('\n')
    assert.deepEqual(parseChat(text), {
      messages: [
        { time: '', sender: '甲', message: '今天很开心' },
        { time: '', sender: '乙', message: '我也是' },
      ],
      skipped: 0, undated: true,
    })
  }
  const mixed = parseChat('2025-05-21\n09:45 小熊：你到哪了？\n阿狸：到家啦\n2025-05-20\n阿狸 16:30\n出发！')
  assert.ok(mixed.undated)
  assert.deepEqual(mixed.messages.map(row => row.message), ['你到哪了？', '到家啦', '出发！'])
  assert.ok(mixed.messages.every(row => !row.time))
})

test('empty forward headers and invalid dates are not analysed as conversation', () => {
  for (const text of [
    '以下是我和甜甜的聊天记录',
    '甲和乙的聊天记录如下：\n————— 2025-5-20 —————\n——————',
    '2025年5月20日 星期二\n阿狸 09:05\n--------',
    '聊天记录\n2025-02-29\n甲 09:30\n早安',
  ]) assert.equal(parseChat(text).messages.length, 0)
  const { messages } = parseChat('2025-03-01\n甲 09:00\n早安\n2025-02-29\n乙 10:00\n不能套用上一个日期')
  assert.deepEqual(messages, [{ time: '2025-03-01 09:00', sender: '甲', message: '早安' }])
})

test('built-in examples and pasted sentences mentioning chat logs remain intact', () => {
  for (const id of [0, 1, 2]) {
    const input = example(id)
    const { messages, undated, skipped } = parseChat(input)
    assert.equal(skipped, 0)
    assert.equal(undated, false)
    assert.equal(messages.map(m => m.time + ' ' + m.sender + '：' + m.message).join('\n'), input)
  }
  const original = '甲：以下是我和小明的聊天记录'
  assert.equal(parseChat(original).messages[0].message, original.slice(2))
})

test('scoring uses bounded integers, handles simple negation, and leaves the input alone', () => {
  const examples = [
    ['我爱你！', '亲密', 1], ['我来帮你', '支持', 1], ['哈哈哈哈', '幽默', 1],
    ['我能理解你的感受', '理解', 1], ['好厉害', '赞美', 1], ['早点睡', '关心', 1],
    ['我保证', '承诺', 1], ['我今天去了公园', '分享', 1], ['我生气了', '冲突', -1],
    ['我不喜欢你', '冷漠', -1], ['我不讨厌你', '中性', 0], ['我不是不爱你', '中性', 0],
    ['我不想你担心', '支持', 1], ['🥰🥰🥰', '亲密', 1], ['嗯', '中性', 0],
  ]
  const input = examples.map(([message]) => Object.freeze({ time: '', sender: '', message }))
  const actual = scoreLocal(input)
  assert.deepEqual(actual.map(row => [row.message, row.dimension, Math.sign(row.score)]), examples)
  assert.ok(actual.every(row => Number.isInteger(row.score) && Math.abs(row.score) <= 5 && row.reason))
})

test('preview hides common personal details and keeps ordinary text and line breaks', () => {
  const text = '我到啦！电话 +86 138-1234-5678，座机 010-12345678\n' +
    '邮箱 dog.cat+2@example.com 微信号abcd-1234，QQ 2312345\n' +
    'https://example.com/?abc=123，身份证 11010120000101123X\n' +
    '地址：幸福路88号 12栋\n花园街11号201室。晚安'
  const output = maskText(text)
  assert.doesNotMatch(output, /1234|example|dog\.cat|abcd|110101|幸福路|花园街|栋|201室/)
  assert.equal(output.split('\n').length, 5)
  assert.match(output, /我到啦！/)
  assert.match(output, /晚安/)
})

test('10,000 short messages are handled without changing order or counts', () => {
  const { messages, skipped } = parseChat('2026-10-09 15:08 甲：早安\n2026-10-09 15:08 乙：哈哈哈\n'.repeat(5000))
  const rows = scoreLocal(messages)
  assert.equal(skipped, 0)
  assert.equal(rows.length, 10000)
  assert.equal(rows[9999].sender, '乙')
  assert.equal(rows[9999].dimension, '幽默')
})

test('WeChat mobile time labels and subsequent pastes survive a broken header', () => {
  const rows = parseChat('Milo\n2026年5月19日 星期二 下午 1:14\n[图片]\nRae 2026年5月19日 上午9:00 Good morning')
  assert.deepEqual(rows.messages.map(r=>[r.time,r.message]),[
    ['2026-05-19 09:00','Good morning'],['2026-05-19 13:14','[图片]']
  ])
  const added = parseChat('Milo 2026年2月31日 09:30\n旧的残行\n\nRae: First message\nMilo：第二句\nLast line')
  assert.deepEqual(added.messages.map(r=>r.message), ['First message','第二句','Last line'])
  assert.equal(added.skipped,2)
})

test('all English samples use the same timestamps as the matching Chinese story', () => {
  for (const n of [0, 1, 2]) {
    const result = parseChat(example(n,true))
    assert.equal(result.skipped,0)
    assert.ok(result.messages.every(row=>row.message && row.message!=='undefined' && /[A-Za-z]/.test(row.message)))
    assert.deepEqual(result.messages.map(row=>row.time),parseChat(example(n)).messages.map(row=>row.time))
  }
})
