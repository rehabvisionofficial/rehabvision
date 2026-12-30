// =============================================================================
// customExercises.js — exercises a physio makes themself, on the body model:
//   'mannequin' -> poses a body figure (start + end pose); the website detects
//                  the movement and angles, then the physio fills in the details
//   'ai'        -> the same, but drafted by the AI builder from a description
//                  (data/exerciseDraft.js) and checked by the physio
//   'template'  -> older ones only (a movement picked from a list); no longer created
// Every way gives the same record: a movement key, angles and text.
// No code is written per exercise; the coach measures it through MOVEMENTS.
//
// Also turns a record into (a) a catalog-shaped entry the website can use like
// a built-in exercise, and (b) the "brief" for adding it to the real catalog
// when a physio suggests it (review team, option D).
// =============================================================================

import { MOVEMENTS, isMovement } from './movements.js'
import { SIDES, checkMotion } from '../shared/motion.js'

export const CUSTOM_PREFIX = 'custom:'
export const MAX_CUSTOM_PER_PHYSIO = 100
export const POSITIONS = ['standing', 'sitting', 'lying_back', 'lying_front', 'lying_side']
export const APP_LANGS = ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr']
export const POSE_KEYS = ['rShoulder', 'rElbow', 'lShoulder', 'lElbow', 'rHip', 'rKnee', 'lHip', 'lKnee', 'trunk', 'rShoulderAbd', 'lShoulderAbd', 'rHipAbd', 'lHipAbd', 'rAnkle', 'lAnkle', 'rWrist', 'lWrist', 'rFingers', 'lFingers']
export const MAX_FRAMES = 8
const MIN_RANGE_DEG = 10 // same as assignments: a rep needs some movement

export const customId = (doc) => CUSTOM_PREFIX + String(doc._id)
export const isCustomId = (id) => typeof id === 'string' && /^custom:[0-9a-f]{24}$/.test(id)
export const objectIdOf = (id) => id.slice(CUSTOM_PREFIX.length)

const text = (v, max, required = true) =>
  typeof v === 'string' && v.trim().length <= max && (!required || v.trim().length > 0)
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi
const angle = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180

// A recording: { view, side, frames: [2–8 poses], times? }. times: { move: [s per frame], hold: [s per frame], back: s }. Older ones: { view, start, end, otherSide }.
// Every joint is optional (missing = 0) and must be a number from -90 to 180.
const validJoints = (p) => p && typeof p === 'object' && !Array.isArray(p) &&
  Object.entries(p).every(([j, v]) => POSE_KEYS.includes(j) && typeof v === 'number' && Number.isFinite(v) && v >= -90 && v <= 180)
const secs = (v, hi) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= hi
const validTimes = (x, n) => x && typeof x === 'object' && Object.keys(x).every((k) => ['move', 'hold', 'back'].includes(k)) && [x.move, x.hold].every((l) => Array.isArray(l) && l.length === n && l.every((v) => secs(v, 60))) && secs(x.back, 20) && x.back >= 0.1 && x.move.slice(1).every((v) => v >= 0.1)
function validPose(pose) {
  if (pose === undefined || pose === null) return true
  if (typeof pose !== 'object' || !['front', 'side'].includes(pose.view)) return false
  if (pose.frames !== undefined) {
    return Object.keys(pose).every((k) => ['view', 'side', 'frames', 'times'].includes(k)) && ['r', 'l', undefined].includes(pose.side) &&
      Array.isArray(pose.frames) && pose.frames.length >= 2 && pose.frames.length <= MAX_FRAMES && pose.frames.every(validJoints) &&
      (pose.times === undefined || validTimes(pose.times, pose.frames.length))
  }
  if (!Object.keys(pose).every((k) => ['view', 'start', 'end', 'otherSide'].includes(k))) return false
  if (pose.otherSide !== undefined && !['relaxed', 'same'].includes(pose.otherSide)) return false
  return validJoints(pose.start) && validJoints(pose.end)
}

// Checks what a physio sends. Returns { error } or { value } (cleaned, only known fields).
export function validateCustom(b) {
  if (!b || typeof b !== 'object') return { error: 'Invalid exercise details' }
  if (!text(b.name, 80)) return { error: 'Exercise name is required (max 80 characters)' }
  if (!isMovement(b.movement)) return { error: 'Unknown movement' }
  // 'template' (pick a movement, type angles) was retired: old ones stay in the database
  if (!['mannequin', 'ai'].includes(b.source)) return { error: 'Invalid exercise details' }
  if (!POSITIONS.includes(b.position)) return { error: 'Invalid exercise details' }
  if (!SIDES.includes(b.side)) return { error: 'Invalid exercise details' }
  if (!angle(b.startAngle) || !angle(b.endAngle) || Math.abs(b.endAngle - b.startAngle) < MIN_RANGE_DEG) {
    return { error: 'Angles must be numbers from 0 to 180, at least 10° apart' }
  }
  if (!text(b.setup, 400)) return { error: 'The starting position is required (max 400 characters)' }
  if (!Array.isArray(b.steps) || b.steps.length < 1 || b.steps.length > 8 || !b.steps.every((s) => text(s, 200))) {
    return { error: 'Add 1 to 8 steps (max 200 characters each)' }
  }
  if (!text(b.camera ?? '', 200, false) || !text(b.equipment ?? '', 100, false)) return { error: 'Invalid exercise details' }
  if (!int(b.holdSeconds ?? 0, 0, 60) || !int(b.defaultReps ?? 10, 1, 100)) return { error: 'Invalid exercise details' }
  if (!APP_LANGS.includes(b.lang)) return { error: 'Invalid exercise details' }
  if (!validPose(b.pose)) return { error: 'Invalid exercise details' }
  const motion = checkMotion(b.motion, { movement: b.movement, side: b.side, isMovement })
  if (motion === undefined || (b.side === 'both' && b.movement === 'finger_flexion')) return { error: 'Invalid exercise details' }
  return {
    value: {
      name: b.name.trim(), movement: b.movement, source: b.source, position: b.position, side: b.side,
      startAngle: b.startAngle, endAngle: b.endAngle,
      setup: b.setup.trim(), steps: b.steps.map((s) => s.trim()),
      camera: (b.camera ?? '').trim(), equipment: (b.equipment ?? '').trim(),
      holdSeconds: b.holdSeconds ?? 0, defaultReps: b.defaultReps ?? 10, lang: b.lang,
      pose: b.pose ?? null, motion,
    },
  }
}

// A custom exercise in the same shape as a catalog exercise, so the website can
// list, name, explain and default it exactly like a built-in one.
export function toCatalogEntry(doc) {
  const m = MOVEMENTS[doc.movement]
  return {
    id: customId(doc),
    custom: true,
    name: doc.name,
    lang: doc.lang,
    movement: doc.movement,
    position: doc.position,
    source: doc.source,
    side: doc.side,
    setup: doc.setup,
    ideal_form: doc.steps,
    equipment: doc.equipment || null,
    hold_seconds: doc.holdSeconds,
    default_reps: doc.defaultReps,
    illustrative_motion_deg: { start: doc.startAngle, end: doc.endAngle, label: 'set by the physiotherapist who created this exercise' },
    measurement: { joint: m.joint, mediapipe_ids: m.ids, preferred_camera_view: doc.camera || null },
    pose: doc.pose ?? null,
    motion: doc.motion ?? null,
    catalogRequest: doc.catalogRequest?.status ?? 'none',
  }
}

const slug = (s) => s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s-]+/g, '_').slice(0, 48) || 'custom_exercise'

// The brief for adding a suggested exercise to the real catalog (option D):
// the catalog JSON entry, the angles.js line, and what is still left to do.
export function catalogBrief(doc) {
  const m = MOVEMENTS[doc.movement]
  const id = slug(doc.name)
  const lo = Math.min(doc.startAngle, doc.endAngle)
  const hi = Math.max(doc.startAngle, doc.endAngle)
  const entry = {
    id,
    name: doc.name,
    region: ['elbow', 'shoulder', 'wrist', 'hand'].includes(m.joint) ? 'upper_body' : 'lower_body',
    primary_joint: m.joint,
    movement: doc.movement,
    purpose: 'TODO (review team): one-line purpose',
    setup: doc.setup,
    ideal_form: doc.steps,
    reference_rom_deg: { joint: m.joint, motion: doc.movement, neutral: 0, healthy_reference_max: hi, units: 'degrees', clinical_goal_deg: null, interpretation: 'TODO (review team): confirm against a normative source; values came from the physio’s recording.' },
    illustrative_motion_deg: { start: doc.startAngle, end: doc.endAngle, label: 'from the suggesting physio; review before publishing' },
    measurement: {
      joint: m.joint,
      mediapipe_landmarks_per_side: {
        left: m.names.map((n) => (n === 'other_hip' ? 'right_hip' : `left_${n}`)),
        right: m.names.map((n) => (n === 'other_hip' ? 'left_hip' : `right_${n}`)),
      },
      mediapipe_ids: m.ids,
      calculation: `Same as the "${doc.movement}" movement in movements.js (${m.measure}).`,
      preferred_camera_view: doc.camera || `${m.view === 'side' ? 'Side' : 'Front'} view with all measured points visible.`,
      output: `peak_${doc.movement}_deg`,
    },
    form_flags: [],
    sources: ['mediapipe_landmarks'],
  }
  const fn = { flexion: 'flexionAngle', joint: 'jointAngle', hipAbduction: 'hipAbductionAngle', ankleDorsi: 'ankleDorsiflexion', anklePlantar: 'anklePlantarflexion', heelRaise: 'heelRaiseAngle', fingers: 'fingerBend' }[m.measure]
  const args = m.names.map((n) => n.replace('_h', 'H')).join(', ')
  const anglesCode =
    `  ${id}: {\n    landmarks: { left: [${m.ids.left.join(', ')}], right: [${m.ids.right.join(', ')}] },\n` +
    (m.model === 'hand' // the hand model's points, passed as one list
      ? `    model: "hand",\n    measure: (points) => ${fn}(points),\n  },`
      : `    measure: ([${args}]) => ${fn}(${args}),\n  },`)
  return {
    id,
    entry,
    anglesCode,
    checklist: [
      `Add the entry to backend/src/data/rehabilitation_exercises_mediapipe.json (exercises).`,
      `Add the angles.js line to EXERCISES in frontend/src/pose/angles.js.`,
      `Add the name "${doc.name}" in all 8 languages (frontend/src/i18n/messages.js).`,
      `Add "How to do it" in the 7 other languages (frontend/src/i18n/patientText.js); it was written in "${doc.lang}".`,
      `Check the range (${lo}°–${hi}°) against a normative source and add sources.`,
      `Run the tests: they fail until every language has the name and How-to.`,
    ],
  }
}
