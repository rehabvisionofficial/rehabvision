import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exercisesIn, trendOf } from './trendData.js'

const s = (day, targetAngle, peaks, over = {}) => ({ _id: day, exerciseId: 'x', side: 'left', performedAt: `2026-12-${day}T10:00:00Z`, plan: { startAngle: 10, targetAngle, reps: 3 }, reps: peaks.map((peakAngle) => ({ peakAngle, reachedTarget: true, t: 1 })), ...over })

test('one exercise, one side, own target per day, plan changes marked', () => {
  const list = [s('12', 85, [80, 84]), s('10', 90, [70, 80]), s('11', 90, []), s('09', 90, [1], { side: 'right' }), s('13', 85, [1], { source: 'self_report', reps: [] })]
  const { points, unmeasured } = trendOf(list, { exerciseId: 'x', side: 'left' })
  assert.deepEqual(points.map((p) => [p.id, p.target, p.furthest, p.average, p.planChanged]), [['10', 90, 80, 75, false], ['12', 85, 84, 82, true]])
  assert.equal(unmeasured, 2)
  assert.equal(exercisesIn(list).length, 2)
})

test('results measured another way are left out', () => {
  const { points } = trendOf([s('10', 90, [70]), s('11', 90, [80], { measure: 'pose-angle-2' })], { exerciseId: 'x', side: 'left' })
  assert.deepEqual(points.map((p) => p.id), ['11'])
})
