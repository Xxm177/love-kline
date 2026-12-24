import assert from 'node:assert/strict'
import { test } from 'node:test'
import { direction, displayBars, mergeBars, summarize } from '../src/report.ts'
import { parseChat, scoreLocal } from '../src/local.ts'

test('missing AI scores cannot affect totals, averages, mood counts or candles',()=>{
  const rows=scoreLocal(parseChat('2025-06-02 9:00 A：加油\n2025-06-01 9:00 B：早安\n2025-06-01 9:10 A：其他').messages)
  rows[1].score=null
  const result=summarize(rows)
  assert.deepEqual(result.bars.map(b=>b.close),[1,4])
  assert.deepEqual(result.bars.map(b=>b.volume),[1,1])
  assert.deepEqual([result.positive,result.neutral,result.negative,result.missing,result.scored],[2,0,0,1,2])
  assert.equal(result.total/result.scored,2)
  assert.equal(result.favorites[0],2)
})

test('consecutive days cross a month boundary and undated snippets do not invent dates',()=>{
  const dated=summarize(scoreLocal(parseChat('2024-03-01 8:02 乙：早安\n2024-02-28 9:21 甲：晚安\n2024-02-29 13:38 乙：嘿嘿').messages))
  assert.match(dated.fact,/3 天/)
  const plain=summarize(scoreLocal(parseChat('甲：哈哈哈\n乙：哈哈哈\n你在哪里').messages))
  assert.match(plain.fact,/2 句/)
  assert.equal(plain.days,false)
  assert.equal(plain.bars[2].label,'第 3 条')
})

test('large undated conversations stay bounded while retaining every score',()=>{
  const report=summarize(scoreLocal(parseChat('加油\n你太过分\n'.repeat(5000)).messages))
  assert.ok(report.bars.length<=120)
  assert.equal(report.bars.reduce((n,b)=>n+b.volume,0),10000)
  assert.equal(report.bars.at(-1).close,0)
  assert.equal(report.bars[0].high,3)
  assert.equal(report.bars[0].low,0)
})

test('single-message candles move from the previous close even after zooming',()=>{
  const {bars}=summarize(scoreLocal(parseChat('加油\n我生气了\n嗯\n我爱你').messages))
  const plotted=displayBars(bars)
  assert.deepEqual(plotted.map(b=>[b.open,b.close,b.low,b.high]),[[0,3,0,3],[3,0,0,3],[0,0,0,0],[0,5,0,5]])
  assert.deepEqual(plotted.map(b=>direction(b).color),['#ee5266','#19897d','#918a91','#ee5266'])
  const zoomed=plotted.slice(1,3)
  const merged=mergeBars(zoomed)
  assert.equal(direction(merged).title,'降温')
  assert.deepEqual([merged.open,merged.close,merged.volume,merged.low,merged.high],[3,0,2,0,3])
  assert.equal(direction(mergeBars(plotted.slice(0,2))).title,'持平')
  assert.deepEqual(bars.map(b=>b.open),[3,0,0,5])
})

test('day candles keep true multi-message OHLC and lone negative days have a green body',()=>{
  const {bars}=summarize(scoreLocal(parseChat([
    '2026-06-01 7:00 A：我生气了',
    '2026-06-02 9:00 B：我爱你',
    '2026-06-02 9:01 A：我生气了',
    '2026-06-03 7:00 A：嗯',
    '2026-06-03 7:01 B：加油',
  ].join('\n')).messages))
  const original=structuredClone(bars)
  const plotted=displayBars(bars)
  assert.deepEqual(plotted.map(b=>direction(b).title),['降温','降温','升温'])
  assert.deepEqual(plotted.slice(1),original.slice(1))
  assert.deepEqual(bars,original)
  assert.equal(mergeBars(plotted).volume,5)
})
