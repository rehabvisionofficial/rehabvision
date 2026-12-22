import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { addDays, affectedDays, itemStatus, localDate, nextPlanned, todayView, validateSchedule, versionsOn, weekStart, weekView, zoned } from './schedule.js'

const ex = { exerciseId: 'a', side: 'right', reps: 6, sets: 1 }
const v = (over = {}) => ({ version: 1, effectiveFrom: '2026-12-01', schedule: { mode: 'days', days: [1, 3, 5] }, exercises: [ex], ...over })
const at = (date, time = '12:00') => new Date(`${date}T${time}:00Z`)
const did = (date, over = {}) => ({ exerciseId: 'a', side: 'right', totalReps: 6, goodReps: 6, performedAt: at(date), ...over })
// 2026-12-14 is a Monday

test('the website uses the same file', (t) => {
  const copy = new URL('../../../frontend/src/program/schedule.js', import.meta.url)
  if (!existsSync(copy)) return t.skip('backend deployed on its own')
  assert.equal(readFileSync(copy, 'utf8').replace(/\r/g, ''), readFileSync(new URL('./schedule.js', import.meta.url), 'utf8').replace(/\r/g, ''))
})

test('Monday and Wednesday done, Friday ahead: 2 of 3, two of two due, Thursday is rest', () => {
  const versions = [v()]
  const sessions = [did('2026-12-14'), did('2026-12-16', { totalReps: 3 }), did('2026-12-16', { totalReps: 3, performedAt: at('2026-12-16', '13:00') })]
  const wed = weekView({ versions, sessions, now: at('2026-12-16', '15:00') })
  assert.deepEqual([wed.completed, wed.planned, wed.dueCompleted, wed.due, wed.percent], [2, 3, 2, 2, 100])
  assert.deepEqual(wed.days.map((d) => d.status), ['completed', 'rest', 'completed', 'rest', 'upcoming', 'rest', 'rest'])
  const thu = todayView({ versions, sessions, now: at('2026-12-17') })
  assert.equal(thu.state, 'rest')
  assert.equal(thu.next, '2026-12-18')
  // a replayed result on the same day still counts once
  assert.equal(weekView({ versions, sessions: [...sessions, did('2026-12-16')], now: at('2026-12-16', '15:00') }).completed, 2)
})

test('today is not overdue until it is settled; missing days are unlogged, not zero', () => {
  const w = weekView({ versions: [v()], sessions: [], now: at('2026-12-16') })
  assert.deepEqual([w.due, w.unlogged, w.percent], [1, 1, 0])
  assert.equal(weekView({ versions: [v()], sessions: [], now: at('2026-12-14') }).percent, null) // nothing was due yet
})

test('no schedule: nothing is due, missed or a percentage', () => {
  const versions = [v({ schedule: { mode: 'none' } })]
  const w = weekView({ versions, sessions: [did('2026-12-15')], now: at('2026-12-16') })
  assert.deepEqual([w.planned, w.due, w.percent, w.unlogged, w.completed], [null, null, null, 0, 1])
  assert.equal(todayView({ versions, sessions: [], now: at('2026-12-16') }).state, 'unscheduled')
})

test('a weekly goal has no due dates and is met by separate days', () => {
  const versions = [v({ schedule: { mode: 'weekly', perWeek: 2 } })]
  const sessions = [did('2026-12-14'), did('2026-12-14'), did('2026-12-15')]
  const w = weekView({ versions, sessions, now: at('2026-12-16') })
  assert.deepEqual([w.completed, w.planned, w.due, w.percent], [2, 2, null, null])
  assert.equal(todayView({ versions, sessions, now: at('2026-12-16') }).state, 'goalMet')
  assert.equal(todayView({ versions, sessions: [did('2026-12-14')], now: at('2026-12-16') }).state, 'due')
})

test('stops, skips, partial work and pauses stay apart from completion', () => {
  const two = v({ exercises: [ex, { ...ex, exerciseId: 'b' }] })
  const now = at('2026-12-16')
  const state = (sessions, extra) => todayView({ versions: [two], sessions, now, ...extra }).state
  assert.equal(state([did('2026-12-16')]), 'interrupted')
  assert.equal(state([did('2026-12-16', { totalReps: 2, outcome: 'stopped' })]), 'stopped')
  assert.equal(state([did('2026-12-16'), did('2026-12-16', { exerciseId: 'b' })]), 'complete')
  assert.equal(state([], { pauses: [{ from: '2026-12-15', until: '2026-12-20' }] }), 'paused')
  const w = weekView({ versions: [two], sessions: [], pauses: [{ from: '2026-12-14', until: '2026-12-18' }], now: at('2026-12-19') })
  assert.deepEqual([w.planned, w.due, w.days[0].status], [1, 1, 'paused'])
  assert.equal(itemStatus(ex, [did('2026-12-16', { totalReps: 0 })]).status, 'none') // 0/0 is never "completed"
  assert.equal(itemStatus({ ...ex, sets: 3 }, [did('2026-12-16')]).status, 'partial')
  assert.equal(itemStatus(ex, [did('2026-12-16', { totalReps: 0, source: 'self_report', outcome: 'completed' })]).status, 'completed')
})

test('changing the plan keeps the past: old days use the old plan, a finished day stays finished', () => {
  const versions = [v({ exercises: [{ ...ex, reps: 6 }] }), v({ version: 2, effectiveFrom: '2026-12-16', exercises: [{ ...ex, reps: 20 }], schedule: { mode: 'days', days: [2, 4] } })]
  const w = weekView({ versions, sessions: [did('2026-12-14'), did('2026-12-16')], now: at('2026-12-16', '18:00') })
  assert.deepEqual(w.days.map((d) => d.status), ['completed', 'rest', 'completed', 'upcoming', 'rest', 'rest', 'rest'])
  assert.equal(versionsOn(versions, '2026-12-16').length, 2)
  assert.deepEqual(affectedDays(versions[0], versions[1], [], '2026-12-16', 4), [
    { date: '2026-12-16', before: true, after: false }, { date: '2026-12-17', before: false, after: true }, { date: '2026-12-18', before: true, after: false },
  ])
})

test('days follow the program time zone, through midnight and both Beirut clock changes', () => {
  assert.equal(localDate('2026-12-16T21:59:00Z', 'Asia/Beirut'), '2026-12-16') // 23:59
  assert.equal(localDate('2026-12-16T22:01:00Z', 'Asia/Beirut'), '2026-12-17') // 00:01
  // clocks go forward at midnight on 29 March 2026: 00:00 becomes 01:00
  assert.deepEqual(zoned('2026-03-28T21:59:00Z', 'Asia/Beirut'), { date: '2026-03-28', minutes: 23 * 60 + 59 })
  assert.deepEqual(zoned('2026-03-28T22:00:00Z', 'Asia/Beirut'), { date: '2026-03-29', minutes: 60 })
  // and back on 25 October 2026
  assert.equal(localDate('2026-10-24T21:30:00Z', 'Asia/Beirut'), '2026-10-24')
  assert.equal(addDays('2026-03-28', 1), '2026-03-29')
  assert.equal(addDays('2026-10-24', 2), '2026-10-26')
  assert.equal(weekStart('2026-12-20'), '2026-12-14') // Sunday belongs to the week before
  assert.equal(nextPlanned({ versions: [v({ effectiveFrom: '2026-01-01', schedule: { mode: 'days', days: [0] } })] }, '2026-03-28'), '2026-03-29')
})

test('date windows', () => {
  const versions = [v({ schedule: { mode: 'days', days: [1, 3, 5], start: '2026-12-16', end: '2026-12-18' } })]
  assert.equal(todayView({ versions, sessions: [], now: at('2026-12-14') }).state, 'notStarted')
  assert.equal(todayView({ versions, sessions: [], now: at('2026-12-21') }).state, 'ended')
  assert.equal(weekView({ versions, sessions: [], now: at('2026-12-21'), week: '2026-12-14' }).planned, 2)
})

test('schedules are checked', () => {
  assert.deepEqual(validateSchedule(undefined), { schedule: { mode: 'none' } })
  assert.deepEqual(validateSchedule({ mode: 'days', days: [5, 1, 1] }).schedule, { mode: 'days', days: [1, 5] })
  for (const bad of [{ mode: 'daily' }, { mode: 'days', days: [] }, { mode: 'days', days: [7] }, { mode: 'weekly', perWeek: 0 },
    { mode: 'days', days: [1], start: '2026-02-30' }, { mode: 'days', days: [1], start: '2026-05-02', end: '2026-05-01' }]) {
    assert.ok(validateSchedule(bad).error, JSON.stringify(bad))
  }
})
