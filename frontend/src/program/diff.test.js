import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diffPlans } from './diff.js'
import { comparable, exerciseName, sessionFacts } from './format.js'
import { CARE } from '../i18n/care.js'

const a = { exerciseId: 'supine_heel_slide', side: 'right', startAngle: 15, targetAngle: 90, permittedMin: 0, permittedMax: 100, reps: 6, stopCriteria: 'x' }

test('plan differences: values, direction, side, added, removed', () => {
  assert.deepEqual(diffPlans([a], [{ ...a, sets: 1, restSeconds: 0 }]), []) // older plans have neither field
  assert.deepEqual(diffPlans([a], [{ ...a, targetAngle: 85 }])[0].fields, [['targetAngle', 90, 85]])
  assert.equal(diffPlans([a], [{ ...a, startAngle: 90, targetAngle: 15 }])[0].turned, true)
  const side = diffPlans([a], [{ ...a, side: 'left' }])
  assert.deepEqual(side.map((d) => [d.kind, d.otherSide]), [['added', true], ['removed', undefined]])
})

test('counts in words: 12 recorded of 6 planned, nothing measured, self-report, both directions', () => {
  const t = CARE.en
  const reps = [118, 60, 90].map((peakAngle) => ({ peakAngle, reachedTarget: peakAngle > 75, t: 1 }))
  const f = sessionFacts({ plan: { ...a, reps: 6 }, reps, totalReps: 12, goodReps: 7 }, t)
  assert.equal(f.text, '6 planned · 12 recorded · 7 reached the target')
  assert.equal(f.notes.length, 1)
  assert.equal(f.stats.bestAngle, 118)
  const empty = sessionFacts({ plan: a, reps: [], totalReps: 0, goodReps: 0 }, t)
  assert.deepEqual([empty.text, empty.measured, empty.stats.averageAngle], ['Nothing was measured', false, null])
  assert.equal(sessionFacts({ plan: a, reps: [], totalReps: 0, source: 'self_report', reportedReps: 6 }, t).measured, false)
  const down = sessionFacts({ plan: { ...a, startAngle: 90, targetAngle: 15 }, reps: [{ peakAngle: 20, reachedTarget: true, t: 1 }, { peakAngle: 40, reachedTarget: false, t: 2 }] }, t)
  assert.deepEqual([down.grows, down.stats.bestAngle], [false, 20])
  assert.equal(sessionFacts({ plan: { ...a, sets: 2 }, reps, totalReps: 3, goodReps: 2 }, t).planned, 12)
})

test('names: never an internal id', () => {
  const t = CARE.en
  const id = 'custom:65f000000000000000000001'
  assert.equal(exerciseName({ exerciseId: id, exerciseName: 'Arm and knee raises' }, { t }), 'Arm and knee raises')
  assert.equal(exerciseName({ exerciseId: id }, { t }), t.care.customExercise)
  assert.equal(exerciseName({ exerciseId: 'old_one' }, { t }), t.care.unavailableExercise)
  assert.equal(exerciseName({ exerciseId: 'x', exerciseName: 'English' }, { t, names: { x: 'Localized' } }), 'Localized')
})

test('only like is compared with like', () => {
  const s = { exerciseId: 'x', side: 'left', totalReps: 3 }
  assert.equal(comparable(s, { ...s }), true)
  assert.equal(comparable(s, { ...s, side: 'right' }), false)
  assert.equal(comparable(s, { ...s, totalReps: 0 }), false)
  assert.equal(comparable(s, { ...s, source: 'self_report' }), false)
  assert.equal(comparable(s, { ...s, measure: 'pose-angle-2' }), false)
})
