const stories = [
  [
    ['18:23|我今天下班看到一只橘猫', '18:24|哈哈哈，是不是又在面包店门口', '18:26|对！这次给你拍了张照片'],
    ['08:06|早安，新的一天也要加油', '08:15|今天可能要加班'],
    ['21:15|你怎么总是看完就不回', '21:25|我生气了'],
    ['08:18|对不起，昨晚手机没电了', '08:23|记得吃早饭呀，等你忙完再聊', '08:26|有你真好'],
    ['11:10|我们周六去海边吧', '11:12|一言为定！'],
    ['20:09|明天好像会下雨', '20:13|那算了', '20:30|随便你'],
    ['08:52|我刚刚看到天气预报，放晴啦！', '08:53|我去接你，带上小相机', '08:54|好想你呀，快来'],
    ['19:20|给你看我们昨天的合照', '19:22|哈哈哈海风把你吹成了蒲公英', '19:24|照片洗了两张，有一张想放在你钱包里'],
    ['22:10|今天也在想那片海', '22:11|我也是', '22:15|其实我更想见你'],
    ['19:45|你知道我为什么一直约你看海吗', '19:46|因为海盐冰淇淋？', '19:47|因为我好喜欢你，想每个周末都见到你。'],
  ],
  [
    ['09:05|你猜我买到了什么！', '09:06|演唱会门票？'],
    ['09:13|是两张！我是不是很厉害', '09:20|你最棒了，奶茶我请！'],
    ['13:00|我今天又要加班了', '13:05|辛苦了，要不要我去车站等你'],
    ['18:01|你怎么总是临时改时间', '18:04|我也不想的'],
    ['19:22|抱歉，让你等这么久', '19:24|没关系，赶上最后一首也很值'],
    ['21:50|哈哈哈哈，合唱的时候你怎么跑调了', '21:51|笑死，隔壁还跟我一起跑了', '21:52|下次我们一起去学唱歌吧'],
    ['09:00|我拍了昨天散场时的星空', '09:02|好美！下次换我买票'],
  ],
  [
    ['07:20|起了吗，今天答辩', '07:26|好紧张，想逃走'],
    ['07:33|加油！等你下台一起吃火锅', '07:40|你一定行，别担心'],
    ['11:04|刚出来，感觉搞砸了', '11:05|我在听，慢慢说'],
    ['15:30|你还在忙吗', '16:25|怎么不回我了', '17:00|随便你'],
    ['17:35|对不起，刚才在开会', '17:36|我来啦，想抱你一下'],
    ['18:20|我过啦！！！', '18:21|太厉害了！快下楼，火锅和我都在等你'],
  ],
]
const english = [
  [
  'I saw a ginger cat after work!','Haha, outside the bakery again?','Yep. Got a photo this time. [Image]',
    "Good morning! You've got this.","I might be working late.",
    'You always ignore me.','I’m angry.',
    'Sorry, my phone died.','Have you eaten? We can talk later.',"You're the best.",
    'Beach on Saturday?',"It's a date!",
    'Might rain tomorrow.','Maybe another day.','Whatever.',
    'Guess what? The sky’s clear!',"I'll pick you up. Bring your camera.",'I miss you. Hurry!',
    'Look at this! Our beach photo.','Haha, the wind turned you into a dandelion.','Got a print for your wallet.',
    'Still thinking about that beach.','Me too.','I want to see you even more.',
    'Know why I keep asking you to the beach?','The sea salt ice cream?','Because I love you. I want to see you every weekend.'
  ],
  [
    "Guess what I got!", "Concert tickets?",
    "Two of them! Pretty good, right?", "You're the best. Tea is on me!",
    "Working late again today.", "Long day. Want me to meet you at the station?",
    "Why do you always change plans at the last minute?", "I didn't mean to.",
    "Sorry to keep you waiting.", "It's okay, the last song was worth it.",
    "Haha, that duet was so out of tune.", "The whole row started singing with us!", "Let's take singing lessons together.",
    "Got a photo of the stars on our way out.", "Beautiful! I'll get the tickets next time."
  ],
  [
    "You up? My thesis defense is today.", "I'm so nervous I want to run away.",
    "You've got this! Hot pot after?", "I believe in you. Don't worry.",
    "I just got out. I think I messed up.", "I'm here. Take your time.",
    "Still busy?", "Why won't you reply?", "Whatever.",
    "Sorry, I was in a meeting.", "I'm here now. Sending a hug.",
    "I passed!!!", "Proud of you! Come down, your hot pot and I are waiting."
  ],
]

export function example(index: number, inEnglish = false) {
  let count = 0
  return stories[index % stories.length].flatMap((day, i) => day.map(line => {
    const [time, words] = line.split('|')
    const position = count++
    const body = inEnglish ? english[index % english.length][position] : words
    const name = inEnglish ? (position % 2 ? ' Jamie: ' : ' Sam: ') : (position % 2 ? ' 年糕：' : ' 布丁：')
    return '2026-05-' + String(10 + i).padStart(2, '0') + ' ' + time
      + name + body
  })).join('\n')
}
