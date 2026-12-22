// The weekly "needs attention" rules. Run: cd backend && node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { flagPatients, weeklyStatsPipeline } from './flags.js'

const p = (id, name = `P${id}`) => ({ _id: id, name })
const row = (id, s) => ({ _id: id, sessions: 3, total: 30, good: 30, lastSeen: new Date('2026-11-29'), maxPain: 0, incidents: [], ...s })
const names = (list) => list.map((f) => f.name)

test('few or no sessions alone say nothing: only a schedule sets an expectation', () => {
  assert.deepEqual(flagPatients([p('a')], []), [])
  assert.deepEqual(flagPatients([p('a')], [row('a', { sessions: 1 })]), [])
})

test('3 good sessions and no pain: not flagged', () => {
  assert.deepEqual(flagPatients([p('a')], [row('a')]), [])
})

test('each rule gives its reason', () => {
  const [f] = flagPatients([p('a')], [row('a', { sessions: 2, total: 20, good: 8, maxPain: 7, incidents: ['knee clicked'] })])
  assert.deepEqual(f.reasons, [
    'only 40% of reps reached the target',
    'pain rated 7/10',
    'reported: knee clicked',
  ])
  assert.equal(f.quality, 0.4)
})

test('sessions without completed reps are flagged', () => {
  const [f] = flagPatients([p('a')], [row('a', { total: 0, good: 0 })])
  assert.deepEqual(f.reasons, ['sessions had no completed reps'])
})

test('empty incident notes are ignored', () => {
  assert.deepEqual(flagPatients([p('a')], [row('a', { incidents: [null, '', undefined] })]), [])
})

test('worst first: incidents, then pain, then lowest quality', () => {
  const list = flagPatients(
    [p('low'), p('pain'), p('inc'), p('lower')],
    [row('low', { good: 12 }), row('pain', { maxPain: 9 }), row('inc', { incidents: ['fell'] }), row('lower', { good: 3 })],
  )
  assert.deepEqual(names(list), ['Pinc', 'Ppain', 'Plower', 'Plow'])
})

test('stats are matched to patients by id, whatever its type', () => {
  const id = { toString: () => '65f000000000000000000001' } // like a Mongo ObjectId
  assert.deepEqual(flagPatients([p(id)], [row('65f000000000000000000001')]), [])
})

test('the database query only reads this week, for these patients', () => {
  const since = new Date('2026-11-23')
  const [match] = weeklyStatsPipeline(['a', 'b'], since)
  assert.deepEqual(match, { $match: { patient: { $in: ['a', 'b'] }, performedAt: { $gte: since } } })
})
