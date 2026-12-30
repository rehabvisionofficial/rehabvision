// =============================================================================
// programs.js — reading and publishing a patient's program (models/Program.js).
//
// Patients linked before versions existed have exercises but no Program: they
// are shown as version 0, with no schedule ("Assigned exercises"). Nothing is
// guessed about how often they should exercise. The first publish makes it 1.
// =============================================================================

import Program from '../models/Program.js'
import CustomExercise from '../models/CustomExercise.js'
import ExerciseResource from '../models/ExerciseResource.js'
import Session from '../models/Session.js'
import User from '../models/User.js'
import { EXERCISES_BY_ID, isValidExerciseId, MAX_EXERCISES_PER_PATIENT } from './exercises.js'
import { customId, isCustomId, objectIdOf } from './customExercises.js'
import { maxExercises } from './physioStatus.js'
import { checkAssignments, checkSchedule, programChanges } from '../shared/program.js'
import { addDays, DEFAULT_TIME_ZONE, exerciseKey, isDate, isTimeZone, localDate, versionOn } from '../shared/schedule.js'

const LEGACY_FROM = '2000-01-01'
const plain = (d) => (d?.toObject ? d.toObject() : d)

// The versions that belong to the patient's current connection, oldest first
export async function loadPrograms(patient) {
  if (!patient.physio) return []
  const physio = patient.physio._id ?? patient.physio
  const list = await Program.find({ patient: patient._id, physio, endedOn: { $exists: false } }).sort({ version: 1 }).lean()
  if (list.length) return list
  const exercises = (patient.exercises ?? []).map((a) => withoutIds(plain(a)))
  return exercises.length ? [legacy(patient, exercises)] : []
}
const withoutIds = ({ _id, createdAt, updatedAt, ...a }) => a
const legacy = (patient, exercises) => ({ version: 0, effectiveFrom: LEGACY_FROM, timeZone: DEFAULT_TIME_ZONE, exercises, schedule: { type: 'none' }, changes: [] })

export const zoneOf = (programs) => programs.at(-1)?.timeZone ?? DEFAULT_TIME_ZONE

// Today's program, and User.exercises brought in line with it (a version can
// start on a later date than the day it was published)
export async function currentProgram(patient, programs, now = new Date()) {
  const program = versionOn(programs, localDate(now, zoneOf(programs)))
  if (program?.version > 0) {
    const wanted = program.exercises.map(mirror)
    const have = (patient.exercises ?? []).map((a) => mirror(plain(a)))
    if (JSON.stringify(wanted) !== JSON.stringify(have)) {
      // Only this field and only while still connected: two requests at once, or a
      // physio disconnecting right now, can't get in each other's way
      await User.updateOne({ _id: patient._id, physio: patient.physio?._id ?? patient.physio }, { $set: { exercises: wanted } })
      patient.exercises = wanted
      patient.unmarkModified?.('exercises')
    }
  }
  return program
}
const MIRRORED = ['exerciseId', 'side', 'rhythm', 'startAngle', 'targetAngle', 'permittedMin', 'permittedMax', 'reps', 'sets', 'restSec', 'instructions', 'allowSelfReport', 'recognition', 'stopCriteria', 'clinicalClearance']
const mirror = (a) => Object.fromEntries(MIRRORED.filter((k) => a[k] !== undefined && a[k] !== null).map((k) => [k, a[k]]))

// The exercise as it is written today, kept with the version
function snapshot(a, custom, media) {
  const c = custom.get(a.exerciseId)
  const files = media.filter((m) => m.exerciseId === a.exerciseId).map((m) => m._id)
  if (c) {
    return {
      ...a, name: c.name, lang: c.lang, movement: c.movement, position: c.position, setup: c.setup, steps: [...c.steps],
      camera: c.camera || null, equipment: c.equipment || null, holdSeconds: c.holdSeconds || 0, media: files,
      ...(c.motion ? { motion: c.motion, madeSide: c.side } : {}),
    }
  }
  const e = EXERCISES_BY_ID[a.exerciseId]
  return { ...a, name: e?.name, lang: 'en', movement: e?.movement, setup: e?.setup, steps: e?.ideal_form, camera: e?.measurement?.preferred_camera_view ?? null, media: files }
}

/**
 * Checks what a physio wants to publish. Returns { error } or { next, changes, programs }.
 * body: { exercises, schedule?, effectiveFrom?, timeZone? }
 * keepDetails: older app versions don't know about sets, rest or schedules; what
 *   they leave out keeps its current value instead of being wiped.
 */
export async function draftProgram(physio, patient, body, { keepDetails = false, clearance = true, now = new Date() } = {}) {
  const programs = await loadPrograms(patient)
  const last = programs.at(-1)
  const custom = new Map((await CustomExercise.find({ owner: physio._id }).lean()).map((c) => [customId(c), c]))
  let input = body?.exercises
  if (keepDetails && Array.isArray(input) && last) {
    const old = new Map(last.exercises.map((a) => [exerciseKey(a), a]))
    input = input.map((a) => {
      const b = a && typeof a === 'object' ? old.get(exerciseKey(a)) : null
      return b ? { ...Object.fromEntries(['rhythm', 'sets', 'restSec', 'instructions', 'allowSelfReport', 'recognition'].filter((k) => b[k] !== undefined).map((k) => [k, b[k]])), ...a } : a
    })
  }
  const checked = checkAssignments(input, {
    limit: Math.min(maxExercises(physio) ?? Infinity, MAX_EXERCISES_PER_PATIENT),
    isKnown: (id) => isValidExerciseId(id) || custom.has(id),
    movementOf: (id) => custom.get(id)?.movement,
    clearance,
  })
  if (checked.error) return { error: checked.error }

  const timeZone = isTimeZone(body.timeZone) ? body.timeZone : last?.timeZone ?? DEFAULT_TIME_ZONE
  const today = localDate(now, timeZone)
  const effectiveFrom = body.effectiveFrom ?? today
  if (!isDate(effectiveFrom) || effectiveFrom < today || effectiveFrom > addDays(today, 366)) return { error: 'The start date must be today or later' }
  const plan = checkSchedule(keepDetails && body.schedule === undefined ? last?.schedule : body.schedule, effectiveFrom)
  if (plan.error) return { error: plan.error }

  const media = await ExerciseResource.find({ owner: physio._id, exerciseId: { $in: checked.exercises.map((a) => a.exerciseId) } }).select('exerciseId').lean()
  const next = {
    patient: patient._id, physio: physio._id, physioName: physio.name,
    effectiveFrom, timeZone, schedule: plan.schedule,
    exercises: checked.exercises.map((a) => snapshot(a, custom, media)),
  }
  // Compared with what this patient would follow on that day otherwise (the newest
  // version may only start later)
  return { programs, next, changes: programChanges(versionOn(programs, effectiveFrom) ?? last, next) }
}

// Saves the draft as the next version. `baseVersion` is the version the editor
// started from: if someone published since, nothing is saved ({ stale: true }).
export async function publishProgram(patient, draft, baseVersion, now = new Date()) {
  const current = draft.programs.at(-1)?.version ?? 0
  if (baseVersion !== undefined && baseVersion !== current) return { stale: true, version: current }
  // Numbers go on across connections, so a result always points at one version
  const newest = await Program.findOne({ patient: patient._id }).sort({ version: -1 }).select('version').lean()
  // Changing a plan from before versions: keep it as a version, so old and new can be compared
  let number = newest?.version ?? 0
  if (draft.programs[0]?.version === 0) {
    // Someone else published the first version in the meantime
    if (await Program.exists({ patient: patient._id, endedOn: { $exists: false } })) return { stale: true, version: number }
    const old = draft.programs[0]
    await Program.create({ ...old, patient: patient._id, physio: draft.next.physio, physioName: draft.next.physioName, timeZone: draft.next.timeZone, version: ++number, publishedAt: patient.linkedAt ?? patient.createdAt ?? now })
      .catch((e) => { if (e.code !== 11000) throw e })
  }
  try {
    const program = await Program.create({ ...draft.next, version: number + 1, changes: draft.changes, publishedAt: now })
    await currentProgram(patient, await loadPrograms(patient), now)
    return { program: program.toObject() }
  } catch (e) {
    if (e.code === 11000) return { stale: true, version: number + 1 }
    throw e
  }
}

// Disconnecting (either side): the plan stops today; its versions stay for the records
export async function endPrograms(patient, now = new Date()) {
  const programs = await loadPrograms(patient)
  await Program.updateMany({ patient: patient._id, endedOn: { $exists: false } }, { $set: { endedOn: localDate(now, zoneOf(programs)) } })
  patient.physio = null
  patient.exercises = []
  patient.programPauses = undefined
  patient.planSeen = undefined
  patient.linkedAt = undefined
}

// Is this custom exercise in a plan that is in use or still to start?
export async function customInUse(id) {
  const latest = await Program.aggregate([
    { $match: { endedOn: { $exists: false }, 'exercises.exerciseId': id } },
    { $limit: 200 }, { $project: { patient: 1 } },
  ])
  for (const patient of new Set(latest.map((p) => String(p.patient)))) {
    const versions = await Program.find({ patient, endedOn: { $exists: false } }).sort({ version: 1 }).lean()
    const today = localDate(new Date(), zoneOf(versions))
    const active = [versionOn(versions, today), ...versions.filter((v) => v.effectiveFrom > today)]
    if (active.some((v) => v?.exercises.some((a) => a.exerciseId === id))) return true
  }
  return false
}

// Before a custom exercise is renamed or deleted: results saved without a name
// (from before names were recorded) keep the one they were done under
export const keepOldName = (doc) =>
  Session.updateMany({ exerciseId: customId(doc), exerciseName: { $exists: false } }, { $set: { exerciseName: doc.name, exerciseLang: doc.lang } })

// The exercise name to store with a result
export async function nameForRecord(exerciseId, program, side) {
  const planned = program?.exercises.find((a) => a.exerciseId === exerciseId && a.side === side) ?? program?.exercises.find((a) => a.exerciseId === exerciseId)
  if (planned?.name) return { exerciseName: planned.name, exerciseLang: planned.lang }
  if (isValidExerciseId(exerciseId)) return { exerciseName: EXERCISES_BY_ID[exerciseId].name, exerciseLang: 'en' }
  const doc = isCustomId(exerciseId) ? await CustomExercise.findById(objectIdOf(exerciseId)).select('name lang').lean() : null
  return doc ? { exerciseName: doc.name, exerciseLang: doc.lang } : null
}

// Adds missing names to results that are about to be shown. `sessions` were
// already checked to belong to the reader; only the name is looked up.
export async function addNames(sessions) {
  const ids = [...new Set(sessions.filter((s) => !s.exerciseName && isCustomId(s.exerciseId)).map((s) => objectIdOf(s.exerciseId)))]
  if (!ids.length) return sessions
  const names = new Map((await CustomExercise.find({ _id: { $in: ids } }).select('name lang').lean()).map((c) => [customId(c), c]))
  return sessions.map((s) => {
    const c = !s.exerciseName && names.get(s.exerciseId)
    return c ? { ...s, exerciseName: c.name, exerciseLang: c.lang } : s
  })
}
