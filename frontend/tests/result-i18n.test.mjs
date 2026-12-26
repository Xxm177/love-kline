import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scoreLocal } from '../src/local.ts'
import { movement, reportText, summarize } from '../src/report.ts'

test('English report copy covers local cues without changing message text or scores', () => {
  const texts = [
    '我陪着你', 'We are done', 'I am upset', 'Stop texting me', 'Whatever', 'I love you',
    'Miss you', 'I promise', 'You got this', 'Sorry', 'Thank you', '好些了吗', 'Are you okay?',
    '记得带伞', '哈哈', 'good morning', 'Look at this', 'photo.jpg', 'Not proud of you', '笔记',
  ]
  const rows = scoreLocal(texts.map(message => ({ sender:'关心', message, time:'' })))
  const original = structuredClone(rows)
  for (const {dimension, reason} of rows) {
    assert.doesNotMatch(reportText(dimension,true), /\p{Script=Han}/u)
    assert.doesNotMatch(reportText(reason,true), /\p{Script=Han}/u)
    assert.equal(reportText(reason,false),reason)
  }
  for (const item of Object.values(movement)) {
    assert.doesNotMatch(reportText(item.title,true), /\p{Script=Han}/u)
  }
  const summary=summarize(rows)
  assert.doesNotMatch(summary.titleEn+summary.factEn,/\p{Script=Han}/u)
  assert.match(summary.title+summary.fact,/\p{Script=Han}/u)
  assert.equal(summary.speakers[0][0],'关心')
  assert.deepEqual(rows,original)
})
