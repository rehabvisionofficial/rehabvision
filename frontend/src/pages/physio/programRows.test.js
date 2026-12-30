import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changeRow, cleanSchedule, fromRow, newRow, rowErrors, rowNotes, scheduleErrors, toRow } from './programRows.js'
import { checkAssignments, programChanges } from '../../shared/program.js'
import care from '../../i18n/care/en.js'

const t = { care, enter0to180: 'x', aboveSafeMin: 'x', outsideSafeRange: 'x', atLeastFromStart: () => 'x', writeWhenStop: 'x', confirmClearance: 'x' }
const catalog = { exercises: [{ id: 'a', illustrative_motion_deg: { start: 90, end: 0 }, recommended_angles_deg: { start: 80, target: 10, permitted_min: 0, permitted_max: 95 } }, { id: 'custom:1', custom: true, side: 'left', illustrative_motion_deg: { start: 10, end: 90 } }] }
const saved = { exerciseId: 'a', side: 'right', startAngle: 80, targetAngle: 10, permittedMin: 0, permittedMax: 95, reps: 8, stopCriteria: 'Pain', clinicalClearance: true }

test('clearance is never confirmed for the physio, except for what is already published for this patient', () => {
  assert.equal(newRow(catalog, 'a').clinicalClearance, false)
  assert.equal(toRow(saved).clinicalClearance, false)
  const kept = toRow(saved, { clearance: true })
  assert.equal(kept.clinicalClearance, true)
  assert.equal(changeRow(kept, { side: 'left' }).clinicalClearance, false)
  assert.equal(changeRow(kept, { exerciseId: 'custom:1' }).clinicalClearance, false)
  assert.equal(changeRow(kept, { reps: '9' }).clinicalClearance, true)
})

test('recognition settings: empty stays empty, limits are shown at the field, another exercise starts without them', () => {
  assert.equal('recognition' in fromRow(toRow(saved)), false)
  const row = toRow({ ...saved, recognition: { holdSec: 3, strictness: 'lenient' } }, { clearance: true })
  assert.deepEqual(fromRow(row).recognition, { holdSec: 3, strictness: 'lenient' }); assert.deepEqual(rowErrors(row, [row], t), {})
  assert.deepEqual(Object.keys(rowErrors({ ...row, recognition: { holdSec: '900' } }, [row], t)), ['holdSec'])
  assert.deepEqual(changeRow(row, { exerciseId: 'custom:1' }).recognition, {}); assert.deepEqual(changeRow(row, { reps: '9' }).recognition, row.recognition)
})

test('opening and publishing without edits changes nothing, and passes the server rules', () => {
  const out = fromRow(toRow(saved, { clearance: true }))
  assert.deepEqual(programChanges({ exercises: [saved] }, { exercises: [out] }), [])
  assert.equal(checkAssignments([out], { isKnown: () => true }).error, undefined)
})

test('an empty field is an error, never a zero', () => {
  const r = { ...newRow(catalog, 'a'), startAngle: '', stopCriteria: ' ', reps: '2.5' }
  const e = rowErrors(r, [r], t)
  for (const f of ['startAngle', 'stopCriteria', 'reps', 'clinicalClearance']) assert.ok(e[f], f)
  assert.equal(rowErrors(r, [r], t, { clearance: false }).clinicalClearance, undefined)
  const twin = { ...r, key: 'other' }
  assert.ok(rowErrors(r, [r, twin], t).side)
})

test('an unusual direction or side is pointed out, not changed', () => {
  assert.deepEqual(rowNotes({ ...newRow(catalog, 'a'), startAngle: '10', targetAngle: '80' }, catalog), ['opposite'])
  assert.deepEqual(rowNotes({ ...newRow(catalog, 'custom:1'), side: 'right' }, catalog), ['otherSide'])
  assert.equal(newRow(catalog, 'custom:1').side, 'left')
})

test('schedule', () => {
  assert.deepEqual(scheduleErrors({ type: 'days', days: [] }, { from: '2026-03-01', today: '2026-03-02' }), { days: 'pickDay', from: 'badDate' })
  assert.deepEqual(scheduleErrors({ type: 'weekly', perWeek: 2, endDate: '2026-03-01' }, { from: '2026-03-02', today: '2026-03-02' }), { endDate: 'badEnd' })
  assert.deepEqual(cleanSchedule({ type: 'days', days: [5, 1], perWeek: 3, endDate: '' }), { type: 'days', days: [1, 5] })
})
