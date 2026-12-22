// =============================================================================
// program.js — publishing a plan and reading it back. The plan in use lives on
// the patient (User.exercises + User.program); every published version is also
// kept, unchanged, in ProgramVersion. Day rules are in schedule.js.
// =============================================================================

import User from '../models/User.js'
import Session from '../models/Session.js'
import ProgramVersion from '../models/ProgramVersion.js'
import CustomExercise from '../models/CustomExercise.js'
import ExerciseResource from '../models/ExerciseResource.js'
import { EXERCISES_BY_ID } from './exercises.js'
import { customId, isCustomId, objectIdOf } from './customExercises.js'
import { DEFAULT_TIME_ZONE, localDate, nextPlanned, todayView, weekView } from './schedule.js'

// How reps and angles are measured (frontend/src/pose/angles.js). Change it when
// that maths changes, so old and new results are never compared as equals.
export const MEASURE_VERSION = 'pose-angle-1'
export const LIVE_FIELDS = 'exerciseId exerciseName side plan reps totalReps goodReps painScore incident performedAt source reportedReps outcome stopReason difficulty trackingGaps measure programVersion occurrence reportedAt physio'

export const zoneOf = (patient) => patient.program?.timeZone ?? DEFAULT_TIME_ZONE

// The name and instructions an assignment is published with. customs: this physio's own exercises.
export function withSnapshot(a, customs) {
  const doc = customs.get(a.exerciseId)
  if (!doc) return { ...a, name: EXERCISES_BY_ID[a.exerciseId]?.name }
  return {
    ...a,
    name: doc.name,
    instructions: { lang: doc.lang, setup: doc.setup, steps: [...doc.steps], camera: doc.camera, equipment: doc.equipment, holdSeconds: doc.holdSeconds },
  }
}

// A template keeps the exercise settings only. The physio confirms each patient again.
const TEMPLATE_FIELDS = ['exerciseId', 'side', 'startAngle', 'targetAngle', 'permittedMin', 'permittedMax', 'reps', 'sets', 'restSeconds', 'stopCriteria']
export const templateFrom = (exercises) => exercises.map((a) => Object.fromEntries(TEMPLATE_FIELDS.filter((k) => a[k] !== undefined).map((k) => [k, a[k]])))
export function templateSchedule(schedule) {
  const { start: _start, end: _end, ...rest } = schedule ?? { mode: 'none' }
  return rest
}

// Publishes a plan: keeps the version, then switches the patient to it. Returns
// { patient } or { conflict: true } if someone else published in between.
export async function publish({ patient, physio, exercises, schedule, timeZone, allowSelfReport, message, baseVersion, now = new Date() }) {
  const live = patient.program?.version ?? null
  if (baseVersion !== undefined && (baseVersion ?? null) !== live) return { conflict: true }
  const [customs, media, last] = await Promise.all([
    CustomExercise.find({ owner: physio._id, _id: { $in: exercises.map((a) => a.exerciseId).filter(isCustomId).map(objectIdOf) } }),
    ExerciseResource.find({ owner: physio._id, exerciseId: { $in: exercises.map((a) => a.exerciseId) } }).select('exerciseId kind title').lean(),
    ProgramVersion.findOne({ patient: patient._id }).sort({ version: -1 }).select('version').lean(),
  ])
  const byId = new Map(customs.map((d) => [customId(d), d]))
  const full = exercises.map((a) => withSnapshot(a, byId))
  const version = Math.max(last?.version ?? 0, live ?? 0) + 1
  const today = localDate(now, timeZone)
  const meta = { version, effectiveFrom: today, timeZone, schedule, allowSelfReport: Boolean(allowSelfReport), message: message || undefined }

  let saved
  try {
    saved = await ProgramVersion.create({
      ...meta, patient: patient._id, physio: physio._id, physioName: physio.name, measure: MEASURE_VERSION,
      exercises: full.map((a) => ({
        ...a, sets: a.sets ?? 1, unit: 'degrees', direction: a.targetAngle >= a.startAngle ? 'increasing' : 'decreasing',
        media: media.filter((m) => m.exerciseId === a.exerciseId).map((m) => ({ id: String(m._id), kind: m.kind, title: m.title })),
      })),
    })
  } catch (e) {
    if (e.code === 11000) return { conflict: true }
    throw e
  }
  const pauses = (patient.program?.pauses ?? []).map((p) => ({ from: p.from, until: p.until }))
  const updated = await User.findOneAndUpdate(
    { _id: patient._id, physio: physio._id, 'program.version': live }, // null also matches "no program yet"
    { $set: { exercises: full, program: { ...meta, publishedAt: now, ...(pauses.length ? { pauses } : {}) } } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!updated) {
    await ProgramVersion.deleteOne({ _id: saved._id })
    return { conflict: true }
  }
  return { patient: updated }
}

// The link ended: no version applies after today, for any physio
export const endPrograms = (patient, now = new Date()) =>
  ProgramVersion.updateMany({ patient: patient._id, endedOn: { $exists: false } }, { $set: { endedOn: localDate(now, zoneOf(patient)) } })

// The versions schedule.js needs. A plan made before versions existed counts as
// "assigned, no days": nothing was ever due, so nothing was missed.
export function versionsFor(patient, stored) {
  if (stored.some((v) => v.version === patient.program?.version)) return stored
  return patient.exercises?.length
    ? [...stored.filter((v) => v.endedOn), { version: patient.program?.version ?? 0, effectiveFrom: '1970-01-01', schedule: { mode: 'none' }, exercises: patient.exercises }]
    : stored.filter((v) => v.endedOn)
}

// Today and this week for many patients at once (two queries, however many there are)
export async function progressFor(patients, now = new Date(), week) {
  const ids = patients.map((p) => p._id)
  const since = week ? new Date(new Date(week).getTime() - 2 * 86400000) : new Date(now.getTime() - 9 * 86400000)
  const range = week ? { $gte: since, $lt: new Date(new Date(week).getTime() + 9 * 86400000) } : { $gte: since }
  const [versions, sessions] = await Promise.all([
    ProgramVersion.find({ patient: { $in: ids } }).select('patient version effectiveFrom endedOn schedule exercises').lean(),
    Session.find({ patient: { $in: ids }, performedAt: range }).select('-reps').sort({ performedAt: 1 }).lean(),
  ])
  const group = (list) => list.reduce((m, x) => m.set(String(x.patient), [...(m.get(String(x.patient)) ?? []), x]), new Map())
  const v = group(versions)
  const s = group(sessions)
  return new Map(patients.map((p) => {
    const key = String(p._id)
    const ctx = { versions: versionsFor(p, v.get(key) ?? []), pauses: p.program?.pauses ?? [], sessions: s.get(key) ?? [], now, timeZone: zoneOf(p) }
    const today = todayView(ctx)
    return [key, { today, week: weekView({ ...ctx, week }), next: today.state === 'due' ? today.date : nextPlanned(ctx, today.date), sessions: ctx.sessions }]
  }))
}

// Older records have no name. Fill it in for physio-made exercises this person
// may see: only the name, never the rest of someone else's library.
export async function nameSessions(sessions) {
  const ids = [...new Set(sessions.filter((s) => !s.exerciseName && isCustomId(s.exerciseId)).map((s) => s.exerciseId))]
  const names = new Map()
  if (ids.length) {
    const kept = await ProgramVersion.find({ patient: { $in: [...new Set(sessions.map((s) => String(s.patient)))] }, 'exercises.exerciseId': { $in: ids } }).select('exercises').lean()
    const docs = await CustomExercise.find({ _id: { $in: ids.map(objectIdOf) } }).select('name').lean()
    for (const d of docs) names.set(customId(d), d.name)
    for (const v of kept) for (const x of v.exercises) if (x.name) names.set(x.exerciseId, x.name)
  }
  return sessions.map((s) => ({ ...s, exerciseName: s.exerciseName ?? names.get(s.exerciseId) ?? EXERCISES_BY_ID[s.exerciseId]?.name }))
}

// Before a physio-made exercise is renamed or deleted: write its name on old records
export const keepName = (doc) =>
  Session.updateMany({ exerciseId: customId(doc), exerciseName: { $exists: false } }, { $set: { exerciseName: doc.name } })

