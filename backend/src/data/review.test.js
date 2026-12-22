import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reviewItems } from './review.js'

const now = new Date('2026-12-16T12:00:00Z')
const patients = [{ _id: 'p1', name: 'Maya', exercises: [{}] }]
const week = { from: '2026-12-14', mode: 'none', unlogged: 0, days: [] }
const make = (over = {}) => reviewItems({ patients, sessions: [], threads: [], actions: [], now, progress: new Map([['p1', { week, today: { state: 'unscheduled' }, sessions: [{ performedAt: now, totalReps: 5, goodReps: 5 }], ...over.progress }]]), ...over.input })
const pain8 = { _id: 's1', patient: 'p1', performedAt: '2026-12-15T10:00:00Z', reportedAt: '2026-12-15T10:01:00Z', painScore: 8, exerciseId: 'a', side: 'right' }

test('a pain report stays on the list whatever comes later, and names its own session', () => {
  const [item] = make({ input: { sessions: [pain8] } })
  assert.deepEqual([item.ref, item.kind, item.reasons, item.status, item.painScore], ['session:s1', 'report', ['pain'], 'open', 8])
})

test('decisions: acknowledged is still open work, reviewed is settled, a newer report opens it again', () => {
  const act = (status, eventAt = pain8.reportedAt) => make({ input: { sessions: [pain8], actions: [{ ref: 'session:s1', status, eventAt, history: [] }] } })[0]
  assert.equal(act('acknowledged').resolved, false)
  assert.equal(act('reviewed').resolved, true)
  const again = act('handled', '2026-12-15T10:00:30Z')
  assert.deepEqual([again.status, again.reopened, again.resolved], ['open', true, false])
})

test('no schedule, no expectation: two sessions are not "too few"', () => {
  assert.deepEqual(make(), [])
  assert.deepEqual(make({ progress: { sessions: [] } }).map((i) => i.kind), ['quiet'])
  const missing = make({ progress: { week: { ...week, mode: 'days', due: 2, unlogged: 1, days: [{ date: '2026-12-14', status: 'unlogged' }] } } })
  assert.deepEqual(missing.map((i) => [i.kind, i.unlogged]), [['missing', 1]])
})

test('low share of target reps counts measured reps only', () => {
  const s = (extra) => ({ performedAt: now, totalReps: 0, goodReps: 0, ...extra })
  assert.deepEqual(make({ progress: { sessions: [s({ totalReps: 10, goodReps: 4 })] } }).map((i) => i.kind), ['quality'])
  assert.deepEqual(make({ progress: { sessions: [s({})] } }).map((i) => i.kind), ['tracking'])
  assert.deepEqual(make({ progress: { sessions: [s({ source: 'self_report' })] } }), [])
})
