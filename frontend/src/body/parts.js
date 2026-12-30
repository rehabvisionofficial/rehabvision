// =============================================================================
// parts.js — which joints of a posed or recorded movement belong together as ONE exercise,
// and what the figure plays for one patient's assignment. No React, no three.js.
//   part = { movement, side, start, end, how, on }   (how: see shared/motion.js; on: part of the exercise)
// It only proposes. The physiotherapist sees every joint and can take one out.
// =============================================================================

import { MOVEMENTS, landmarksFor } from '../pose/angles.js'
import { MEASURES, detectMovement, recordingFor, upgradeRecording } from '../pose/mannequin.js'
import { choiceOf, mirrorJoints, otherSide } from '../shared/motion.js'
import { copySide, fromRecording, mirrorMotion, toRecording } from './motion.js'

const LEAST = 15 // degrees: less is not worth measuring
const SMALL = ['ankle_dorsiflexion', 'ankle_plantarflexion', 'wrist_flexion_extension'] // the camera reads them roughly: offered, not chosen
const same = (a, b) => a.movement === b.movement && a.side === b.side

// Every joint that moves in the positions, with how far it is on its way at each of them (0 to 1)
function waysOf(frames) {
  return Object.entries(MEASURES).filter(([m]) => m !== 'finger_flexion').flatMap(([movement, measure]) => ['right', 'left'].flatMap((side) => {
    const v = frames.map((f) => measure(f, side[0])), start = v[0], end = v.reduce((a, b) => (Math.abs(b - start) > Math.abs(a - start) ? b : a), start)
    return Math.abs(end - start) < LEAST ? [] : [{ movement, side, start: Math.round(start), end: Math.round(end), way: v.map((x) => (x - start) / (end - start)) }]
  }))
}
const apart = (a, b) => Math.max(...a.way.map((x, i) => Math.abs(x - b.way[i])))

// lead: { movement, side } of the main joint. -> { choice: 'left' | 'right' | 'both' | 'alternating', parts }
export function proposeParts(recording, lead = detectMovement(recording)) {
  const { frames } = upgradeRecording(recording)
  if (!lead || (frames?.length ?? 0) < 2) return { choice: lead?.side ?? 'right', parts: [] }
  const ways = waysOf(frames), key = lead.movement === 'heel_raise' ? 'ankle_plantarflexion' : lead.movement
  const main = ways.find((w) => w.movement === key && w.side === lead.side), twin = ways.find((w) => w.movement === key && w.side !== lead.side)
  if (!main) return { choice: lead.side, parts: [] }
  const alternating = Boolean(twin) && main.way.every((x, i) => Math.min(x, twin.way[i]) < 0.3)
  const together = Boolean(twin) && !alternating && apart(main, twin) < 0.25
  const parts = ways.filter((w) => !(alternating && w.side !== lead.side && apart(w, main) >= 0.25)).map(({ way, ...w }) => {
    const how = apart({ way }, main) < 0.25 ? 'line' : 'path'
    return { ...w, movement: w.movement === key ? lead.movement : w.movement, how, on: !SMALL.includes(w.movement) || same(w, main) || (together && same(w, twin)) }
  })
  return { choice: alternating ? 'alternating' : together ? 'both' : lead.side, parts }
}

// The same exercise for another choice of side
export function partsFor(parts, movement, choice) {
  const home = parts.find((p) => p.movement === movement && p.how === 'line')?.side; if (!home) return parts
  const whole = parts.some((p) => p.movement === movement && p.side !== home && p.how === 'line') // it already has both sides
  const one = (s) => (whole ? parts.filter((p) => p.side === s) : s === home ? parts : mirrorJoints(parts))
  if (choice !== 'both') return one(choice === 'alternating' ? home : choice)
  const all = [...one('right'), ...one('left')]
  return all.filter((p, i) => all.findIndex((x) => same(x, p)) === i)
}

// What is saved as exercise.motion; null = only the main joint, as exercises have always been
export function motionOf(parts, { movement, side, rhythm, startAngle, endAngle }) {
  const turns = choiceOf({ side, rhythm }) === 'alternating', home = parts.find((p) => p.movement === movement && p.how === 'line')?.side ?? 'right'
  const leads = (side === 'both' ? (turns ? [home] : ['right', 'left']) : [side]).map((s) => ({ movement, side: s, start: startAngle, end: endAngle, how: 'line' }))
  const others = parts.filter((p) => p.on && !leads.some((l) => same(l, p)) && !(movement === 'heel_raise' && p.movement.startsWith('ankle')) && !(p.movement === movement && side !== 'both'))
    .map(({ movement: m, side: s, start, end, how }) => ({ movement: m, side: s, start, end, how }))
  if (!others.length && !turns) return null
  return { ...(turns ? { rhythm: 'alternating' } : {}), joints: [...leads, ...others] }
}

// A demonstration the therapist has checked, as the beginning of an exercise for patients.
// t: a template (demonstrate/templates.js). Positions changed by hand afterwards are measured on the figure.
export function fromDemonstration(t) {
  const o = t.observed ?? {}, recording = toRecording(t.motion)
  const found = o.parts ? { movement: o.movement, side: o.side } : detectMovement(recording) ?? { movement: 'knee_flexion', side: 'right', startAngle: 0, endAngle: 90 }
  const posed = proposeParts(recording, found), parts = o.parts ? o.parts.map((p) => ({ ...p, on: true })) : posed.parts
  const lead = parts.find((p) => p.movement === found.movement && p.side === found.side) ?? { start: found.startAngle, end: found.endAngle }
  const choice = o.parts ? o.choice : posed.choice, hold = Math.max(...t.motion.keys.map((k) => k.hold))
  return { name: t.name, recording, movement: found.movement, startAngle: String(lead.start), endAngle: String(lead.end), parts,
    side: choice === 'alternating' ? 'both' : choice, rhythm: choice === 'alternating' ? 'alternating' : undefined, holdSeconds: String(hold >= 2 ? Math.round(hold) : 0) }
}

// ---------- what the figure plays for one assignment ----------
const POSED = { standing_shoulder_abduction: 'ShoulderAbd', standing_shoulder_scaption: 'ShoulderAbd' }
function builtIn({ exerciseId, startAngle, targetAngle }) { // no positions are stored: only the measured joint, plainly
  const ids = String(landmarksFor(exerciseId, 'right') ?? ''), movement = ids && Object.keys(MOVEMENTS).find((m) => String(MOVEMENTS[m].ids.right) === ids)
  if (!movement) return null
  const rec = recordingFor({ position: /^(seated|sit)_/.test(exerciseId) ? 'sitting' : 'standing', movement, side: 'right', startAngle, endAngle: targetAngle })
  if (POSED[exerciseId]) rec.frames = rec.frames.map((f) => ({ ...f, rShoulder: 0, [`r${POSED[exerciseId]}`]: f.rShoulder }))
  return rec
}
const oneSide = (m, side) => ({ ...m, keys: m.keys.map((k) => ({ ...k, pose: Object.fromEntries(Object.entries(k.pose).map(([j, v]) => [j, j.startsWith('trunk') || j[0] === side[0] ? v : m.keys[0].pose[j]])) })) })

// assignment: { exerciseId, side, rhythm?, startAngle, targetAngle }; exercise: its catalog entry ({ pose, … } for a
// physio-made one). -> a motion for poseAt(), or null. The recorded positions are always the base.
export function demoMotion(assignment, exercise) {
  const rec = exercise?.pose ?? builtIn(assignment); if (!rec) return null
  const m = fromRecording(rec), lead = detectMovement(rec), shown = proposeParts(rec, lead).choice, want = choiceOf(assignment)
  if (!lead || shown === want) return m
  if (shown === otherSide(want)) return mirrorMotion(m)
  const s = shown === 'left' || shown === 'right' ? shown : 'right', turn = shown === 'alternating' && lead.side !== s ? mirrorMotion(m) : m
  const single = shown === s ? m : shown === 'both' ? oneSide(m, s) : { ...turn, keys: turn.keys.slice(0, 2), back: turn.keys[2]?.move ?? turn.back }
  if (want === 'both') return { ...single, keys: single.keys.map((k) => ({ ...k, pose: copySide(k.pose, s[0]) })) }
  if (want !== 'alternating') return want === s ? single : mirrorMotion(single)
  const right = s === 'right' ? single : mirrorMotion(single), left = mirrorMotion(right)
  return { ...right, keys: [...right.keys, { ...left.keys[0], move: right.back }, ...left.keys.slice(1)] }
}
