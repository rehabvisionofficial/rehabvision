import { test } from 'node:test'
import assert from 'node:assert/strict'
import { todayState } from './todayState.js'

const now = new Date('2026-03-11T09:00:00Z') // a Wednesday, 11:00 in Beirut
const A = { exerciseId: 'a', side: 'left', reps: 6 }
const B = { exerciseId: 'b', side: 'left', reps: 4, sets: 2 }
const program = (more) => ({ version: 1, effectiveFrom: '2026-03-01', exercises: [A, B], schedule: { type: 'days', days: [1, 3, 5] }, changes: [], ...more })
const plan = (more) => ({ programs: [program()], pauses: [], skips: [], sessions: [], timeZone: 'Asia/Beirut', planSeen: 1, unread: 0, lastActivity: null, ...more })
const s = (a, reps, more) => ({ exerciseId: a.exerciseId, side: 'left', totalReps: reps, goodReps: reps, performedAt: '2026-03-11T08:00:00Z', occurrence: '2026-03-11', endReason: 'finished', ...more })
const state = (p, more) => todayState({ plan: plan(p), linked: true, now, ...more })

test('one state per situation, the most important first', () => {
  assert.equal(state({}, { linked: false }).state, 'unlinked')
  assert.equal(state({ programs: [] }).state, 'noplan')
  assert.equal(state({ programs: [], unread: 1 }).state, 'reply')
  assert.equal(state({ unread: 1 }).state, 'reply')
  assert.equal(state({}).state, 'due')
  assert.equal(state({ programs: [program({ schedule: { type: 'none' } })] }).state, 'assigned')
  assert.equal(state({ programs: [program({ schedule: { type: 'days', days: [4] } })] }).next, '2026-03-12')
  assert.equal(state({ programs: [program({ schedule: { type: 'days', days: [4] } })] }).state, 'rest')
  assert.equal(state({ programs: [program({ schedule: { type: 'days', days: [3], endDate: '2026-03-10' } })] }).state, 'ended')
  assert.deepEqual([state({ pauses: [{ from: '2026-03-10', until: null }] }).state, state({ pauses: [{ from: '2026-03-10', until: '2026-03-15' }] }).until], ['paused', '2026-03-15'])
  assert.equal(state({ skips: [{ date: '2026-03-11' }] }).state, 'skipped')
})

test('started, stopped and finished', () => {
  const half = state({ sessions: [s(A, 6)] })
  assert.deepEqual([half.state, half.done], ['partial', 1])
  assert.equal(state({ sessions: [s(A, 6), s(B, 8)] }).state, 'complete')
  assert.equal(state({ sessions: [s(A, 6), s(B, 2, { endReason: 'stopped' })] }).state, 'stopped')
})

test('a result still on the phone counts, once', () => {
  const summary = { clientId: 'phone-0001', exerciseId: 'a', side: 'left', reps: [], endReason: 'stopped', startedAt: '2026-03-11T08:00:00Z', performedAt: '2026-03-11T08:01:00Z' }
  const got = state({}, { waiting: [summary] })
  assert.deepEqual([got.state, got.pending], ['stopped', true])
  assert.equal(state({ sessions: [s(A, 2, { clientId: 'phone-0001', endReason: 'stopped' })] }, { waiting: [summary] }).sessions.length, 1)
})

test('a changed plan is shown once; the first plan is not a change', () => {
  const v2 = program({ version: 2, exercises: [B, A] })
  assert.equal(state({ programs: [program(), v2] }).state, 'changed')
  assert.equal(state({ programs: [program(), v2], planSeen: 2 }).state, 'due')
  assert.equal(state({ programs: [program({ changes: [{ type: 'added' }] })], planSeen: null }).state, 'due')
})

test('an unread message never opens a paused, ended or changed plan', () => {
  const v2 = program({ version: 2, exercises: [{ ...A, reps: 3 }, B] })
  const ended = program({ schedule: { type: 'days', days: [3], endDate: '2026-03-10' } })
  for (const [p, want] of [[{ pauses: [{ from: '2026-03-10', until: null }] }, 'paused'], [{ programs: [ended] }, 'ended'], [{ programs: [program(), v2] }, 'changed'], [{ programs: [] }, 'reply']]) {
    const got = state({ ...p, unread: 1 })
    assert.deepEqual([got.state, got.canStart], [want, false])
  }
  assert.deepEqual([state({ unread: 1 }).canStart, state({}).canStart, state({}, { linked: false }).canStart], [true, true, false])
})

test('two versions since the last look: everything that is different is told', () => {
  const v2 = program({ version: 2, exercises: [{ ...A, reps: 3 }, B], changes: [{ type: 'changed' }] })
  const v3 = program({ version: 3, exercises: [{ ...A, reps: 3 }, { ...B, sets: 1 }], changes: [{ type: 'changed' }] })
  assert.deepEqual(state({ programs: [program(), v2, v3] }).changes.map((x) => [x.exerciseId, x.field]), [['a', 'reps'], ['b', 'sets']])
  // changed and changed back: nothing is different for this patient
  assert.equal(state({ programs: [program(), v2, program({ version: 3 })] }).state, 'due')
  // the exercise itself was rewritten
  const text = (n, steps) => program({ version: n, exercises: [{ ...A, steps }] })
  assert.deepEqual(state({ programs: [text(1, ['a']), text(2, ['b'])] }).changes.map((x) => x.field), ['howTo'])
})

test('welcome back after two weeks, and never twice', () => {
  assert.equal(state({ lastActivity: '2026-02-20T08:00:00Z' }).state, 'gap')
  assert.equal(state({ lastActivity: '2026-02-20T08:00:00Z' }, { welcomed: true }).state, 'due')
  assert.equal(state({ lastActivity: '2026-03-05T08:00:00Z' }).state, 'due')
})

test('a weekly goal without fixed days', () => {
  const weekly = program({ schedule: { type: 'weekly', perWeek: 1 } })
  assert.equal(state({ programs: [weekly] }).state, 'weekly')
  const mon = (a, n) => s(a, n, { occurrence: '2026-03-09', performedAt: '2026-03-09T08:00:00Z' })
  assert.equal(state({ programs: [weekly], sessions: [mon(A, 6), mon(B, 8)] }).state, 'weekDone')
})
