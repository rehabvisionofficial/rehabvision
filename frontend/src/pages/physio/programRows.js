// =============================================================================
// programRows.js — the rows of the program editor. Form fields are strings while
// editing ('' must not silently become 0). The rules are those of the server
// (shared/program.js), checked here so the exact field is marked before publishing.
// =============================================================================

import { MAX_REST_SEC, MAX_SETS, MIN_RANGE_DEG } from '../../shared/program.js'
import { exerciseKey } from '../../shared/schedule.js'

export const ANGLES = ['startAngle', 'targetAngle', 'permittedMin', 'permittedMax']
export const toNumber = (v) => (String(v ?? '').trim() === '' ? NaN : Number(v))
let next = 0
const newKey = () => `row-${Date.now()}-${next += 1}`

// Starting values for a newly chosen exercise: the catalog's recommended angles, else
// the recorded movement. A starting point, NOT a prescription; every value can be changed.
export function defaultsFor(catalog, exerciseId) {
  const ex = catalog.exercises.find((e) => e.id === exerciseId)
  const rec = ex.recommended_angles_deg
  const { start, end } = ex.illustrative_motion_deg
  const v = rec ? [rec.start, rec.target, rec.permitted_min, rec.permitted_max] : [start, end, Math.min(start, end), Math.max(start, end)]
  return { exerciseId, ...Object.fromEntries(ANGLES.map((f, i) => [f, String(v[i])])) }
}

export const newRow = (catalog, exerciseId) => ({
  key: newKey(), ...defaultsFor(catalog, exerciseId), side: catalog.exercises.find((e) => e.id === exerciseId).side ?? 'right',
  reps: '10', sets: '1', restSec: '', instructions: '', stopCriteria: '', allowSelfReport: false, clinicalClearance: false,
})

// clearance: only an exercise already published for THIS patient keeps its confirmation
export const toRow = (a, { clearance = false } = {}) => ({
  key: newKey(), exerciseId: a.exerciseId, side: a.side, name: a.name, lang: a.lang,
  ...Object.fromEntries(ANGLES.map((f) => [f, String(a[f])])),
  reps: String(a.reps), sets: String(a.sets ?? 1), restSec: a.restSec ? String(a.restSec) : '',
  instructions: a.instructions ?? '', stopCriteria: a.stopCriteria ?? '', allowSelfReport: a.allowSelfReport === true,
  clinicalClearance: clearance && a.clinicalClearance === true,
})

export const fromRow = (r) => ({
  exerciseId: r.exerciseId, side: r.side, ...(r.name ? { name: r.name, lang: r.lang } : {}),
  ...Object.fromEntries(ANGLES.map((f) => [f, toNumber(r[f])])),
  reps: toNumber(r.reps), sets: toNumber(r.sets), ...(toNumber(r.restSec) > 0 ? { restSec: toNumber(r.restSec) } : {}),
  ...(r.instructions.trim() ? { instructions: r.instructions.trim() } : {}), ...(r.allowSelfReport ? { allowSelfReport: true } : {}),
  stopCriteria: r.stopCriteria.trim(), clinicalClearance: r.clinicalClearance,
})

// Another exercise or side is another decision: the confirmation starts again
export function changeRow(row, change) {
  const other = (change.exerciseId && change.exerciseId !== row.exerciseId) || (change.side && change.side !== row.side)
  return { ...row, ...(change.exerciseId ? { name: undefined, lang: undefined } : {}), ...change, ...(other ? { clinicalClearance: false } : {}) }
}

const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi
export function rowErrors(r, rows, t, { clearance = true } = {}) {
  const err = {}
  const c = t.care.ed
  const n = Object.fromEntries(ANGLES.map((f) => [f, toNumber(r[f])]))
  if (rows.some((x) => x.key !== r.key && exerciseKey(x) === exerciseKey(r))) err.side = c.twice
  for (const f of ANGLES) if (!Number.isFinite(n[f]) || n[f] < 0 || n[f] > 180) err[f] = t.enter0to180
  const rangeOk = !err.permittedMin && !err.permittedMax
  if (rangeOk && n.permittedMin >= n.permittedMax) err.permittedMax = t.aboveSafeMin
  for (const f of ['startAngle', 'targetAngle']) if (!err[f] && rangeOk && !err.permittedMax && (n[f] < n.permittedMin || n[f] > n.permittedMax)) err[f] = t.outsideSafeRange
  if (!err.startAngle && !err.targetAngle && Math.abs(n.targetAngle - n.startAngle) < MIN_RANGE_DEG) err.targetAngle = t.atLeastFromStart(MIN_RANGE_DEG)
  if (!whole(toNumber(r.reps), 1, 100)) err.reps = c.whole(1, 100)
  if (!whole(toNumber(r.sets), 1, MAX_SETS)) err.sets = c.whole(1, MAX_SETS)
  if (String(r.restSec).trim() && !whole(toNumber(r.restSec), 0, MAX_REST_SEC)) err.restSec = c.whole(0, MAX_REST_SEC)
  if (!r.stopCriteria.trim()) err.stopCriteria = t.writeWhenStop
  if (clearance && !r.clinicalClearance) err.clinicalClearance = t.confirmClearance
  return err
}

// Things worth a second look, never blocked: the physio decides
export function rowNotes(r, catalog) {
  const ex = catalog.exercises.find((e) => e.id === r.exerciseId)
  if (!ex) return []
  const rec = ex.recommended_angles_deg
  const motion = rec ? rec.target - rec.start : ex.illustrative_motion_deg.end - ex.illustrative_motion_deg.start
  const mine = toNumber(r.targetAngle) - toNumber(r.startAngle)
  return [mine && motion && Math.sign(mine) !== Math.sign(motion) && 'opposite', ex.custom && ex.side && ex.side !== r.side && 'otherSide'].filter(Boolean)
}

export function scheduleErrors(s, { from, today, ending = true }) {
  const err = {}
  if (s.type === 'days' && !s.days?.length) err.days = 'pickDay'
  if (from !== undefined && (!from || from < today)) err.from = 'badDate'
  if (ending && s.type !== 'none' && s.endDate && s.endDate < from) err.endDate = 'badEnd'
  return err
}
export const cleanSchedule = (s) => (s.type === 'days' ? { type: 'days', days: [...s.days].sort(), ...(s.endDate ? { endDate: s.endDate } : {}) }
  : s.type === 'weekly' ? { type: 'weekly', perWeek: s.perWeek ?? 3, ...(s.endDate ? { endDate: s.endDate } : {}) } : { type: 'none' })
