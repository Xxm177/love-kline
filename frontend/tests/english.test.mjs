import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parseChat, scoreLocal} from '../src/local.ts'

test('English and mixed chats retain the original words and score in either direction',()=>{
  const cases = [
    ['I LOVE YOU!',5,'亲密'], ['我今天有点累，I miss you',4,'亲密'],
    ['Are you home safe?',3,'关心'], ['Don’t worry!',3,'支持'], ['I’m here for you.',3,'支持'],
    ['I promise!',3,'承诺'], ['Thanks for today',3,'赞美'], ['I’m sorry',2,'理解'],
    ['LOL 😂',2,'幽默'], ['Good night!',1,'关心'], ['Let’s go for coffee.',1,'分享'],
    ['I’m angry',-3,'冲突'], ['I don’t love you',-4,'冷漠'], ["I don't hate you",0,'中性'],
    ['I’m not angry',0,'中性'], ['No comment',0,'中性'], ['https://example.org/hugs',0,'中性'],
    ['[图片] thanks.jpg',0,'中性']
  ]
  const {messages} = parseChat(cases.map(([text],i)=>(i%2?'小桃：':'Alex: ')+text).join('\n'))
  assert.deepEqual(scoreLocal(messages).map(({message,score,dimension})=>[message,score,dimension]),cases)
})

test('month-first and day-first English dates, AM/PM, overnight and stable ordering',()=>{
  assert.deepEqual(parseChat('[8:25 PM, 4/5/25] Alex: Miss you\n[4/25/25, 12:01:03 AM] Sam: Good morning!').messages,[
    {sender:'Alex',time:'2025-04-05 20:25',message:'Miss you'},
    {sender:'Sam',time:'2025-04-25 00:01:03',message:'Good morning!'}
  ])
  const {messages,skipped} = parseChat('4/5/2025, 12:05 PM - Alex: Did you eat?\n25/05/2025, 8:55 - 小桃: 吃过了\nSee you soon!\n30/02/2025, 25:05 - Sam: invalid')
  assert.equal(skipped,1)
  assert.deepEqual(messages,[
    {sender:'Alex',time:'2025-05-04 12:05',message:'Did you eat?'},
    {sender:'小桃',time:'2025-05-25 08:55',message:'吃过了\nSee you soon!'}
  ])
  assert.deepEqual(parseChat('9:40 PM Alex: see you\n[10:01 PM] 小桃：明天见').messages.map(m=>m.sender),['Alex','小桃'])
})

test('mixed timestamps and date-like image names cannot discard adjacent dialogue',()=>{
  for(const image of ['2025-07-06 09:22 Sam：[图片] 花.jpg','Sam\n2025年7月6日 9:22\n[图片] 2025-07-06_092200.jpg']){
    const res=parseChat('Alex: Good morning!\n'+image+'\n小桃：一起去看海吧！')
    assert.equal(res.skipped,0)
    assert.equal(res.undated,true)
    assert.deepEqual(res.messages.map(m=>m.sender),['Alex','Sam','小桃'])
    assert.deepEqual(res.messages.map(m=>m.message),['Good morning!',image.split('：').at(-1).split('\n').at(-1),'一起去看海吧！'])
  }
})
