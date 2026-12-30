// =============================================================================
// program.js — checks for a patient's exercise program, and what changes between
// two versions of it. Pure functions; the SAME file is in backend/src/shared and
// frontend/src/shared (a test compares them), so the editor, the demo and the
// server apply one set of rules. Nothing is silently "fixed": a bad value is
// refused with a message saying which exercise and why.
// =============================================================================

import { SIDES, choiceOf, sideChoices } from './motion.js'
import { addDays, exerciseKey, isDate, isPausedOn, isPlannedOn, versionOn } from './schedule.js'

export const MIN_RANGE_DEG = 10 // a rep needs some movement to be countable
export const MAX_SETS = 10
export const MAX_REST_SEC = 600
export const MAX_INSTRUCTIONS = 500
// How the camera recognises this patient's repetitions (optional; the app's own values are used for
// what is left out). It decides what is counted, never the target or the safe range.
export const RECOGNITION = { minRomPct: [20, 100], startTolerance: [2, 45], holdSec: [1, 60], maxSpeed: [30, 900], tremor: [2, 30], maxGapSec: [1, 3] }
export const STRICTNESS = ['lenient', 'strict'] // left out = standard
export const COMPENSATION = ['note', 'reject', 'ignore']
const ANGLES = ['startAngle', 'targetAngle', 'permittedMin', 'permittedMax']

const isAngle = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180
const intIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi
const blank = (v) => v === undefined || v === null

// Returns null for wrong settings, {} for none
function cleanRecognition(r) {
  if (blank(r)) return {}
  if (typeof r !== 'object' || Array.isArray(r)) return null
  const out = {}
  for (const [k, allowed] of [['strictness', STRICTNESS], ['compensation', COMPENSATION]]) if (!blank(r[k])) { if (!allowed.includes(r[k])) return null; out[k] = r[k] }
  for (const [k, [lo, hi]] of Object.entries(RECOGNITION)) if (!blank(r[k])) { if (!intIn(r[k], lo, hi)) return null; out[k] = r[k] }
  return out
}

// clearance: a template or draft has none; a published program needs it for every exercise
// movementOf: exercise id -> movement of a physio-made exercise (some cannot be done with both sides)
export function checkAssignments(input, { limit = 50, isKnown, movementOf = () => undefined, clearance = true } = {}) {
  if (!Array.isArray(input)) return { error: 'exercises must be a list' }
  if (input.length > limit) return { error: `A patient can have at most ${limit} exercises` }
  const seen = new Set()
  const exercises = []
  for (const [i, a] of input.entries()) {
    const where = `Exercise ${i + 1}`
    if (!a || typeof a !== 'object') return { error: `${where}: invalid` }
    if (!isKnown(a.exerciseId)) return { error: `${where}: unknown exercise` }
    if (!SIDES.includes(a.side)) return { error: `${where}: side must be left, right or both` }
    if (!sideChoices(a.exerciseId, movementOf(a.exerciseId)).includes(choiceOf(a))) return { error: `${where}: this exercise cannot be done with both sides in this way` }
    const key = exerciseKey(a)
    if (seen.has(key)) return { error: `${where}: this exercise and side is already in the list` }
    seen.add(key)
    for (const field of ANGLES) {
      if (!isAngle(a[field])) return { error: `${where}: ${field} must be a number from 0 to 180` }
    }
    if (a.permittedMin >= a.permittedMax) return { error: `${where}: the permitted minimum must be lower than the maximum` }
    if (a.startAngle < a.permittedMin || a.startAngle > a.permittedMax) return { error: `${where}: the start angle must be inside the permitted range` }
    if (a.targetAngle < a.permittedMin || a.targetAngle > a.permittedMax) return { error: `${where}: the target angle must be inside the permitted range` }
    if (Math.abs(a.targetAngle - a.startAngle) < MIN_RANGE_DEG) return { error: `${where}: start and target must be at least ${MIN_RANGE_DEG}° apart` }
    if (!intIn(a.reps, 1, 100)) return { error: `${where}: repetitions must be a whole number from 1 to 100` }
    if (!blank(a.sets) && !intIn(a.sets, 1, MAX_SETS)) return { error: `${where}: sets must be a whole number from 1 to ${MAX_SETS}` }
    if (!blank(a.restSec) && !intIn(a.restSec, 0, MAX_REST_SEC)) return { error: `${where}: rest must be from 0 to ${MAX_REST_SEC} seconds` }
    if (!blank(a.instructions) && (typeof a.instructions !== 'string' || a.instructions.length > MAX_INSTRUCTIONS)) {
      return { error: `${where}: instructions can have at most ${MAX_INSTRUCTIONS} characters` }
    }
    if (typeof a.stopCriteria !== 'string' || !a.stopCriteria.trim() || a.stopCriteria.length > 500) {
      return { error: `${where}: please write when the patient should stop (max 500 characters)` }
    }
    const recognition = cleanRecognition(a.recognition)
    if (!recognition) return { error: `${where}: movement recognition settings are not valid` }
    if (clearance && a.clinicalClearance !== true) return { error: `${where}: confirm clinical clearance before assigning` }
    exercises.push({
      exerciseId: a.exerciseId, side: a.side, ...(choiceOf(a) === 'alternating' ? { rhythm: 'alternating' } : {}),
      startAngle: a.startAngle, targetAngle: a.targetAngle, permittedMin: a.permittedMin, permittedMax: a.permittedMax,
      reps: a.reps,
      ...(blank(a.sets) || a.sets === 1 ? {} : { sets: a.sets }),
      ...(a.restSec ? { restSec: a.restSec } : {}),
      ...(a.instructions?.trim() ? { instructions: a.instructions.trim() } : {}),
      ...(a.allowSelfReport === true ? { allowSelfReport: true } : {}),
      ...(Object.keys(recognition).length ? { recognition } : {}),
      stopCriteria: a.stopCriteria.trim(),
      ...(clearance ? { clinicalClearance: true } : {}),
    })
  }
  return { exercises }
}

export function checkSchedule(input, effectiveFrom = null) {
  if (blank(input) || input.type === 'none') return { schedule: { type: 'none' } }
  const end = input.endDate || null
  if (end && (!isDate(end) || (effectiveFrom && end < effectiveFrom))) return { error: 'The end date must be on or after the start date' }
  if (input.type === 'days') {
    const days = Array.isArray(input.days) ? [...new Set(input.days)].sort() : []
    if (!days.length || !days.every((d) => intIn(d, 1, 7))) return { error: 'Choose at least one day of the week' }
    return { schedule: { type: 'days', days, ...(end ? { endDate: end } : {}) } }
  }
  if (input.type === 'weekly') {
    if (!intIn(input.perWeek, 1, 7)) return { error: 'Choose 1 to 7 sessions a week' }
    return { schedule: { type: 'weekly', perWeek: input.perWeek, ...(end ? { endDate: end } : {}) } }
  }
  return { error: 'Unknown schedule' }
}

// What a patient or colleague should be told changed. Left and right are different
// exercises here (another side is a removal plus an addition), never a quiet edit.
const FIELDS = ['startAngle', 'targetAngle', 'permittedMin', 'permittedMax', 'reps', 'sets', 'restSec', 'stopCriteria', 'instructions']
const valueOf = (a, f) => a[f] ?? (f === 'sets' ? 1 : f === 'restSec' ? 0 : f === 'instructions' ? '' : null)
const howTo = (a) => JSON.stringify([a.movement ?? null, a.setup ?? '', a.steps, a.camera ?? null, a.equipment ?? null, a.holdSeconds ?? 0, a.motion ?? null])
export function programChanges(before, after) {
  const out = []
  const old = new Map((before?.exercises ?? []).map((a) => [exerciseKey(a), a]))
  const now = new Map((after?.exercises ?? []).map((a) => [exerciseKey(a), a]))
  const id = (a) => ({ exerciseId: a.exerciseId, side: a.side, ...(choiceOf(a) === 'alternating' ? { rhythm: 'alternating' } : {}), ...(a.name ? { name: a.name } : {}) })
  for (const [k, a] of now) {
    const b = old.get(k)
    if (!b) out.push({ type: 'added', ...id(a) })
    else {
      for (const f of FIELDS) if (valueOf(a, f) !== valueOf(b, f)) out.push({ type: 'changed', ...id(a), field: f, from: valueOf(b, f), to: valueOf(a, f) })
      if (choiceOf(a) !== choiceOf(b)) out.push({ type: 'changed', ...id(a), field: 'rhythm', from: choiceOf(b), to: choiceOf(a) })
      if (JSON.stringify(cleanRecognition(a.recognition)) !== JSON.stringify(cleanRecognition(b.recognition))) out.push({ type: 'changed', ...id(a), field: 'recognition' })
      // The exercise itself was edited since (versions keep a copy of its text; the oldest have none)
      if (a.steps && b.steps && howTo(a) !== howTo(b)) out.push({ type: 'changed', ...id(a), field: 'howTo' })
    }
  }
  for (const [k, b] of old) if (!now.has(k)) out.push({ type: 'removed', ...id(b) })
  const order = (p) => (p?.exercises ?? []).map(exerciseKey).filter((k) => old.has(k) && now.has(k)).join()
  if (before && order(before) !== order(after)) out.push({ type: 'order' })
  const plain = (s) => JSON.stringify([s?.type ?? 'none', s?.days ?? null, s?.perWeek ?? null, s?.endDate ?? null])
  if (plain(before?.schedule) !== plain(after?.schedule)) out.push({ type: 'schedule', from: before?.schedule ?? { type: 'none' }, to: after?.schedule ?? { type: 'none' } })
  return out
}

// The planned dates a new version would add, keep or drop, over the next `days` days
export function affectedDates(programs, next, pauses = [], days = 28) {
  const all = [...programs, next]
  const out = { kept: [], added: [], dropped: [] }
  for (let i = 0; i < days; i++) {
    const date = addDays(next.effectiveFrom, i)
    if (isPausedOn(pauses, date)) continue
    const was = isPlannedOn(versionOn(programs, date), date)
    const will = isPlannedOn(versionOn(all, date), date)
    if (was && will) out.kept.push(date)
    else if (will) out.added.push(date)
    else if (was) out.dropped.push(date)
  }
  return out
}
