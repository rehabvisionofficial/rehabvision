// The plan editor's rows and checks. Run: cd frontend && node --test src/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultsFor, fromRow, move, newRow, rowErrors, toRow } from './plan.js'


const t = { enter0to180: 'x', aboveSafeMin: 'x', outsideSafeRange: 'x', atLeastFromStart: () => 'x', enter1to100: 'x', writeWhenStop: 'x', confirmClearance: 'x', clinic: { enterRange: () => 'x', twice: 'x' } }
const saved = { exerciseId: 'seated_knee_extension', side: 'right', startAngle: 90, targetAngle: 15, permittedMin: 0, permittedMax: 100, reps: 8, sets: 3, restSeconds: 0, stopCriteria: 'Sharp pain', clinicalClearance: true }
const row = (extra) => ({ ...toRow(saved), ...extra })

test('a saved exercise survives the form unchanged, a rest of 0 seconds included', () => {
  assert.deepEqual(fromRow(toRow(saved)), saved)
})
test('a plan from before sets existed opens as one set', () => {
  const { sets: _s, restSeconds: _r, ...old } = saved
  assert.deepEqual(fromRow(toRow(old)), { ...old, sets: 1 })
})
test('templates and earlier plans never carry clearance over', () => {
  assert.equal(toRow(saved, false).clinicalClearance, false)
  assert.ok(rowErrors(toRow(saved, false), t).clinicalClearance)
})
test('a start angle above the target is valid; too close is not', () => {
  assert.deepEqual(rowErrors(row(), t), {})
  assert.ok(rowErrors(row({ targetAngle: '85' }), t).targetAngle)
})
test('empty and out of range numbers are flagged on their own field', () => {
  assert.deepEqual(Object.keys(rowErrors(row({ startAngle: '' }), t)), ['startAngle'])
  assert.deepEqual(Object.keys(rowErrors(row({ sets: '11' }), t)), ['sets'])
  assert.deepEqual(Object.keys(rowErrors(row({ restSeconds: '' }), t)), ['restSeconds'])
  assert.deepEqual(Object.keys(rowErrors(row({ permittedMax: '60' }), t)), ['startAngle'])
  assert.deepEqual(rowErrors(row({ sets: '1', restSeconds: '' }), t), {})
})
test('the same exercise and side twice is refused', () => {
  const rows = [row(), row()]
  assert.ok(rowErrors(rows[0], t, rows).side)
  rows[1].side = 'left'
  assert.deepEqual(rowErrors(rows[0], t, rows), {})
})
test('defaults come from the recommended angles, else from the recorded motion', () => {
  const catalog = { exercises: [{ id: 'a', recommended_angles_deg: { start: 10, target: 80, permitted_min: 0, permitted_max: 90 } }, { id: 'b', illustrative_motion_deg: { start: 90, end: 20 } }] }
  assert.deepEqual(defaultsFor(catalog, 'b'), { exerciseId: 'b', startAngle: '90', targetAngle: '20', permittedMin: '20', permittedMax: '90' })
  assert.equal(newRow(catalog).targetAngle, '80')
})
test('moving a row past the end changes nothing', () => {
  assert.deepEqual(move([1, 2, 3], 0, 1), [2, 1, 3])
  assert.deepEqual(move([1, 2, 3], 2, 1), [1, 2, 3])
})
