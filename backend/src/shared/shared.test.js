// Dates, weeks, program checks and review rules (shared/). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  addDays, dayResult, exerciseProgress, isDate, localDate, localTime, nextPlanned, versionOn, weekStart, weekView, zonedInstant,
} from './schedule.js'
import { affectedDates, checkAssignments, checkSchedule, programChanges } from './program.js'
import { periodSignals, sessionReasons, urgency } from './review.js'

const TZ = 'Asia/Beirut'
const knee = { exerciseId: 'heel_slide', side: 'left', startAngle: 0, targetAngle: 90, permittedMin: 0, permittedMax: 110, reps: 10, stopCriteria: 'sharp pain', clinicalClearance: true }
const curl = { ...knee, exerciseId: 'biceps_curl', reps: 6 }
const mwf = { type: 'days', days: [1, 3, 5] }
const v1 = { version: 1, effectiveFrom: '2026-12-14', exercises: [knee], schedule: mwf }
const done = (day, o = {}) => ({ exerciseId: 'heel_slide', side: 'left', totalReps: 10, goodReps: 8, occurrence: day, performedAt: `${day}T15:00:00Z`, programVersion: 1, ...o })

test('the shared rules are the same file on the website and the server', () => {
  for (const f of ['schedule.js', 'program.js', 'review.js', 'motion.js']) {
    const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
    assert.equal(read(`./${f}`), read(`../../../frontend/src/shared/${f}`), f)
  }
})

test('civil dates and Monday weeks', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(weekStart('2026-12-20'), '2026-12-14') // a Sunday belongs to the week before
  assert.equal(weekStart('2026-12-21'), '2026-12-21')
  assert.equal(isDate('2026-02-30'), false)
})

test('a session belongs to the day it started in the program time zone', () => {
  assert.equal(localDate('2026-12-22T21:59:00Z', TZ), '2026-12-22')
  assert.equal(localDate('2026-12-22T22:01:00Z', TZ), '2026-12-23') // midnight in Beirut (UTC+2)
  assert.equal(localDate('2026-07-22T21:01:00Z', TZ), '2026-07-23') // summer time (UTC+3)
})

test('daylight saving in Beirut: the skipped hour and the repeated hour', () => {
  // Spring: clocks go from 00:00 to 01:00 on Sunday 29 March 2026
  assert.equal(localTime(zonedInstant('2026-03-29', '00:30', TZ), TZ), '01:00')
  assert.equal(zonedInstant('2026-03-29', '17:00', TZ).toISOString(), '2026-03-29T14:00:00.000Z')
  assert.equal(zonedInstant('2026-03-28', '17:00', TZ).toISOString(), '2026-03-28T15:00:00.000Z')
  // Autumn: 23:30 happens twice on 24 October; the first one is used
  const twice = zonedInstant('2026-10-24', '23:30', TZ)
  assert.equal(localTime(twice, TZ), '23:30')
  assert.equal(twice.toISOString(), '2026-10-24T20:30:00.000Z')
})

test('three days a week: Monday and Wednesday done, Friday still to come', () => {
  const w = weekView({ programs: [v1], sessions: [done('2026-12-14'), done('2026-12-16')], today: '2026-12-16', tz: TZ })
  assert.equal(w.completed, 2)
  assert.equal(w.goal, 3)
  assert.equal(w.next, '2026-12-18')
  assert.deepEqual([w.toDate.completed, w.toDate.eligible, w.percent], [2, 2, 100])
  assert.deepEqual(w.days.map((d) => d.status), ['completed', 'rest', 'completed', 'rest', 'upcoming', 'rest', 'rest'])
})

test('today is only counted as due once something was recorded or the day is over', () => {
  const open = weekView({ programs: [v1], sessions: [done('2026-12-14')], today: '2026-12-16', tz: TZ })
  assert.equal(open.days[2].status, 'due')
  assert.deepEqual([open.toDate.completed, open.toDate.eligible], [1, 1])
  const later = weekView({ programs: [v1], sessions: [done('2026-12-14')], today: '2026-12-17', tz: TZ })
  assert.equal(later.days[2].status, 'unlogged')
  assert.equal(later.percent, 50)
})

test('several attempts and exercises on one day are one session of the plan', () => {
  const p = { ...v1, exercises: [knee, curl] }
  const s = [done('2026-12-14', { totalReps: 4 }), done('2026-12-14', { totalReps: 6 }), done('2026-12-14', { exerciseId: 'biceps_curl', totalReps: 12 })]
  assert.equal(dayResult([p], '2026-12-14', s), 'completed')
  assert.equal(dayResult([p], '2026-12-14', s.slice(0, 2)), 'partial')
  assert.equal(weekView({ programs: [p], sessions: s, today: '2026-12-14', tz: TZ }).completed, 1)
})

test('planned means repetitions times sets; extras are counted, not cut', () => {
  assert.equal(exerciseProgress([{ ...knee, sets: 3 }], [done('2026-12-14')])[0].state, 'partial')
  const [x] = exerciseProgress([curl], [done('2026-12-14', { exerciseId: 'biceps_curl', totalReps: 12, goodReps: 7 })])
  assert.deepEqual([x.planned, x.attempted, x.reached, x.state], [6, 12, 7, 'done'])
})

test('an old empty record proves nothing, a stop is its own result', () => {
  assert.equal(dayResult([v1], '2026-12-14', [done('2026-12-14', { totalReps: 0, goodReps: 0 })]), 'none')
  const stop = done('2026-12-14', { totalReps: 0, endReason: 'stopped' })
  const other = done('2026-12-14', { exerciseId: 'biceps_curl', performedAt: '2026-12-14T15:10:00Z' })
  assert.equal(dayResult([{ ...v1, exercises: [knee, curl] }], '2026-12-14', [stop, other]), 'stopped')
})

test('a plan changed on the same day still counts the version that was followed', () => {
  const v2 = { ...v1, version: 2, effectiveFrom: '2026-12-16', exercises: [{ ...knee, reps: 15 }] }
  assert.equal(dayResult([v1, v2], '2026-12-16', [done('2026-12-16')]), 'completed')
  assert.equal(dayResult([v1, v2], '2026-12-16', [done('2026-12-16', { programVersion: 2 })]), 'partial')
  assert.equal(versionOn([v1, v2], '2026-12-15').version, 1)
})

test('a break or a new version that starts today does not take back what was done today', () => {
  const v2 = { ...v1, version: 2, effectiveFrom: '2026-12-16', schedule: { type: 'days', days: [2, 4] } }
  const week = (o) => { const w = weekView({ programs: [v1], sessions: [done('2026-12-14'), done('2026-12-16')], today: '2026-12-16', tz: TZ, ...o }); return [w.completed, w.days[2].planned, w.days[2].status] }
  assert.deepEqual(week({ pauses: [{ from: '2026-12-16', until: null }] }), [2, true, 'completed'])
  assert.deepEqual(week({ programs: [v1, v2] }), [2, true, 'completed'])
  // During a break that began before, an extra session is shown but was not planned
  assert.deepEqual(week({ pauses: [{ from: '2026-12-15', until: null }] }), [1, false, 'completed'])
})

test('pauses and rest days are never counted against anyone', () => {
  const pauses = [{ from: '2026-12-16', until: '2026-12-17' }]
  const w = weekView({ programs: [v1], pauses, sessions: [done('2026-12-14')], today: '2026-12-20', tz: TZ })
  assert.equal(w.days[2].status, 'paused')
  assert.equal(w.goal, 2)
  assert.deepEqual([w.toDate.completed, w.toDate.eligible, w.toDate.unlogged], [1, 2, 1])
  assert.equal(nextPlanned([v1], pauses, '2026-12-15'), '2026-12-18')
  assert.equal(nextPlanned([v1], [{ from: '2026-12-15', until: null }], '2026-12-15'), null)
})

test('without a schedule there is no goal, percentage or missed day', () => {
  const w = weekView({ programs: [{ version: 0, effectiveFrom: '2000-01-01', exercises: [knee] }], sessions: [], today: '2026-12-16', tz: TZ })
  assert.deepEqual([w.type, w.goal, w.percent, w.next], ['none', null, null, null])
  assert.ok(w.days.every((d) => d.status === 'open'))
})

test('a weekly goal has no invented dates', () => {
  const p = { ...v1, schedule: { type: 'weekly', perWeek: 3 } }
  const w = weekView({ programs: [p], sessions: [done('2026-12-15'), done('2026-12-15')], today: '2026-12-17', tz: TZ })
  assert.deepEqual([w.goal, w.completed, w.percent, w.next], [3, 1, null, null])
})

// ---- Program checks ----
const known = () => true
test('clearance is required to publish, not to keep a template', () => {
  assert.match(checkAssignments([{ ...knee, clinicalClearance: false }], { isKnown: known }).error, /clinical clearance/)
  const t = checkAssignments([{ ...knee, clinicalClearance: undefined }], { isKnown: known, clearance: false })
  assert.equal('clinicalClearance' in t.exercises[0], false)
})
test('a start angle may be above or below the target', () => {
  assert.ok(checkAssignments([{ ...knee, startAngle: 90, targetAngle: 10 }], { isKnown: known }).exercises)
  assert.ok(checkAssignments([knee], { isKnown: known }).exercises)
})
test('sets, rest and schedules must make sense', () => {
  assert.match(checkAssignments([{ ...knee, sets: 0 }], { isKnown: known }).error, /sets/)
  assert.match(checkAssignments([{ ...knee, restSec: Infinity }], { isKnown: known }).error, /rest/)
  assert.ok(checkSchedule({ type: 'days', days: [] }).error)
  assert.deepEqual(checkSchedule({ type: 'days', days: [5, 1, 1] }).schedule, { type: 'days', days: [1, 5] })
  assert.ok(checkSchedule({ type: 'days', days: [1], endDate: '2026-12-01' }, '2026-12-14').error)
  assert.ok(checkSchedule({ type: 'weekly', perWeek: 8 }).error)
})
test('movement recognition settings: optional, limited, never silently fixed, and a change is named', () => {
  const check = (recognition) => checkAssignments([{ ...knee, clinicalClearance: true, stopCriteria: 'Pain', recognition }], { isKnown: known })
  assert.equal('recognition' in check(undefined).exercises[0], false); assert.equal('recognition' in check({}).exercises[0], false)
  assert.deepEqual(check({ holdSec: 3, strictness: 'lenient', targetAngle: 140, other: 1 }).exercises[0].recognition, { strictness: 'lenient', holdSec: 3 })
  for (const bad of [{ holdSec: 999 }, { minRomPct: 5 }, { tremor: '8' }, { strictness: 'x' }, { compensation: { $gt: '' } }, [], 'x']) assert.match(check(bad).error, /recognition/)
  const after = { exercises: [{ ...knee, recognition: { holdSec: 3 } }], schedule: mwf }
  assert.deepEqual(programChanges(v1, after).map((c) => c.field), ['recognition']); assert.deepEqual(programChanges(after, after), [])
})
test('changes name the field; another side is a removal and an addition', () => {
  const after = { exercises: [{ ...knee, targetAngle: 85 }], schedule: mwf }
  assert.deepEqual(programChanges(v1, after), [{ type: 'changed', exerciseId: 'heel_slide', side: 'left', field: 'targetAngle', from: 90, to: 85 }])
  assert.deepEqual(programChanges(v1, { exercises: [{ ...knee, side: 'right' }], schedule: mwf }).map((c) => c.type), ['added', 'removed'])
})
test('affected dates compare the old and the new plan', () => {
  const next = { ...v1, version: 2, effectiveFrom: '2026-12-21', schedule: { type: 'days', days: [1, 2] } }
  const a = affectedDates([v1], next, [], 7)
  assert.deepEqual(a, { kept: ['2026-12-21'], added: ['2026-12-22'], dropped: ['2026-12-23', '2026-12-25'] })
})

// ---- Review rules ----
test('each report keeps its own reasons', () => {
  assert.deepEqual(sessionReasons({ painScore: 8, endReason: 'stopped' }), ['pain', 'stopped'])
  assert.deepEqual(sessionReasons({ painScore: 0 }), [])
  assert.ok(urgency({ reasons: ['pain'] }) < urgency({ reasons: ['question'] }))
})
test('missed days need a schedule; silence without one is only "quiet"', () => {
  const base = { pauses: [], skips: [], today: '2026-12-20', tz: TZ, week: '2026-12-14', assignedSince: '2026-12-01' }
  const planned = periodSignals({ ...base, programs: [v1], sessions: [done('2026-12-14')] })
  assert.deepEqual(planned.map((x) => [x.reason, x.dates]), [['missed', ['2026-12-16', '2026-12-18']]])
  const free = periodSignals({ ...base, programs: [{ ...v1, schedule: { type: 'none' } }], sessions: [] })
  assert.deepEqual(free.map((x) => x.reason), ['quiet'])
  assert.deepEqual(periodSignals({ ...base, programs: [{ ...v1, schedule: { type: 'none' } }], sessions: [done('2026-12-14'), done('2026-12-16')] }), [])
})

test('both sides: together or in turns, only where the exercise allows it; old plans stay as they were', () => {
  const ex = (o) => ({ exerciseId: 'standing_bicep_curl', side: 'right', startAngle: 0, targetAngle: 90, permittedMin: 0, permittedMax: 130, reps: 10, sets: 2, stopCriteria: 'Stop with pain', ...o })
  const check = (o, movement) => checkAssignments([ex(o)], { isKnown: () => true, movementOf: () => movement, clearance: false })
  assert.equal(check({}).error, undefined)
  assert.ok(!('rhythm' in check({}).exercises[0]))
  assert.equal(check({ side: 'both' }).exercises[0].side, 'both')
  assert.ok(!('rhythm' in check({ side: 'both' }).exercises[0]))
  assert.equal(check({ side: 'both', rhythm: 'alternating' }).exercises[0].rhythm, 'alternating')
  assert.ok(!('rhythm' in check({ side: 'left', rhythm: 'alternating' }).exercises[0]), 'one side has no turns')
  assert.ok(check({ side: 'middle' }).error)
  assert.ok(check({ exerciseId: 'mini_squat', side: 'both', rhythm: 'alternating' }).error, 'a squat has no turns')
  assert.ok(check({ exerciseId: 'custom:a', side: 'both' }, 'finger_flexion').error, 'the hand model sees one hand')
  const day = (o) => ({ exercises: [ex(o)], schedule: { type: 'none' } })
  const changes = programChanges(day({ side: 'both' }), day({ side: 'both', rhythm: 'alternating' }))
  assert.deepEqual(changes.filter((c) => c.field).map((c) => [c.field, c.from, c.to]), [['rhythm', 'both', 'alternating']])
})
