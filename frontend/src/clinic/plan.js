// =============================================================================
// plan.js — the plan editor's rows: form text in, plan out, and the same checks
// as the server (backend/src/routes/physio.js, keep the limits in sync), so the
// exact field is flagged before anything is sent.
// =============================================================================

export const MIN_RANGE_DEG = 10
export const ANGLES = ['startAngle', 'targetAngle', 'permittedMin', 'permittedMax']
const NUMBERS = [...ANGLES, 'reps', 'sets', 'restSeconds']
export const START_REST = '60' // a starting value, explained next to the field

let nextKey = 1 // a stable key per row, so moving rows keeps their fields and focus
const withKey = (row) => ({ ...row, key: `r${nextKey++}` })

// Form fields are strings while editing; '' must not silently become 0
export const toNumber = (v) => (String(v ?? '').trim() === '' ? NaN : Number(v))

// Default values for a newly chosen exercise: the catalog's recommended angles,
// else its reference motion (physio-made exercises). A starting point, NOT a
// prescription: the physio can change every value for the patient.
export function defaultsFor(catalog, exerciseId) {
  const ex = catalog.exercises.find((e) => e.id === exerciseId)
  const rec = ex.recommended_angles_deg
  const { start, end } = ex.illustrative_motion_deg ?? {}
  const v = rec ? [rec.start, rec.target, rec.permitted_min, rec.permitted_max] : [start, end, Math.min(start, end), Math.max(start, end)]
  return { exerciseId, ...Object.fromEntries(ANGLES.map((f, i) => [f, String(v[i])])) }
}

export const newRow = (catalog) =>
  withKey({ ...defaultsFor(catalog, catalog.exercises[0].id), side: 'right', reps: '10', sets: '1', restSeconds: '', note: '', stopCriteria: '', clinicalClearance: false })

// clearance: false when the values come from a template or an earlier plan, so
// they are looked at again for this patient
export const toRow = (a, clearance = true) => withKey({
  exerciseId: a.exerciseId, side: a.side,
  ...Object.fromEntries(NUMBERS.map((f) => [f, a[f] == null ? (f === 'sets' ? '1' : '') : String(a[f])])),
  note: a.note ?? '', stopCriteria: a.stopCriteria ?? '', clinicalClearance: clearance && a.clinicalClearance === true,
})

export function fromRow(r) {
  const sets = toNumber(r.sets)
  return {
    exerciseId: r.exerciseId, side: r.side,
    ...Object.fromEntries(ANGLES.map((f) => [f, toNumber(r[f])])),
    reps: toNumber(r.reps), sets, ...(sets > 1 && { restSeconds: toNumber(r.restSeconds) }),
    ...(r.note.trim() && { note: r.note.trim() }),
    stopCriteria: r.stopCriteria.trim(), clinicalClearance: r.clinicalClearance,
  }
}

const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi

export function rowErrors(r, t, rows = [r]) {
  const err = {}
  const n = Object.fromEntries(NUMBERS.map((f) => [f, toNumber(r[f])]))
  for (const f of ANGLES) if (!Number.isFinite(n[f]) || n[f] < 0 || n[f] > 180) err[f] = t.enter0to180
  if (!err.permittedMin && !err.permittedMax && n.permittedMin >= n.permittedMax) err.permittedMax = t.aboveSafeMin
  const rangeOk = !err.permittedMin && !err.permittedMax
  for (const f of ['startAngle', 'targetAngle']) if (!err[f] && rangeOk && (n[f] < n.permittedMin || n[f] > n.permittedMax)) err[f] = t.outsideSafeRange
  // start may be above target (knee extension goes down): only the distance counts
  if (!err.startAngle && !err.targetAngle && Math.abs(n.targetAngle - n.startAngle) < MIN_RANGE_DEG) err.targetAngle = t.atLeastFromStart(MIN_RANGE_DEG)
  if (!whole(n.reps, 1, 100)) err.reps = t.enter1to100
  if (!whole(n.sets, 1, 10)) err.sets = t.clinic.enterRange(1, 10)
  if (n.sets > 1 && !whole(n.restSeconds, 0, 600)) err.restSeconds = t.clinic.enterRange(0, 600)
  if (rows.some((x) => x !== r && x.exerciseId === r.exerciseId && x.side === r.side)) err.side = t.clinic.twice
  if (!r.stopCriteria.trim()) err.stopCriteria = t.writeWhenStop
  if (!r.clinicalClearance) err.clinicalClearance = t.confirmClearance
  return err
}

export const move = (list, i, step) => {
  const j = i + step
  if (j < 0 || j >= list.length) return list
  const out = [...list]
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}
