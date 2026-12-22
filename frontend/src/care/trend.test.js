import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trendPoints } from './trend.js'

const s = (day, peaks, plan, more) => ({ _id: day, performedAt: `2026-03-${day}T08:00:00Z`, method: 'm1', plan: { startAngle: 0, targetAngle: 90, reps: 2, ...plan }, reps: peaks.map((peakAngle) => ({ peakAngle, reachedTarget: true, t: 1 })), ...more })

test('the furthest angle in the direction of the exercise, oldest first, with the target of that time', () => {
  const up = trendPoints([s('12', [70, 80], { targetAngle: 100 }), s('10', [60, 65])])
  assert.deepEqual(up.map((p) => [p.angle, p.target, p.joined]), [[65, 90, false], [80, 100, true]])
  assert.equal(trendPoints([s('10', [30, 12], { startAngle: 90, targetAngle: 0 })])[0].angle, 12)
})

test('never joined across another start angle, direction or method; nothing invented without measurements', () => {
  const p = trendPoints([s('10', [60]), s('11', [60], { startAngle: 10 }), s('12', [60], { startAngle: 10 }, { method: undefined }), s('13', [], {}), s('14', [], {}, { source: 'self_report' })])
  assert.deepEqual(p.map((x) => x.joined), [false, false, false])
})
