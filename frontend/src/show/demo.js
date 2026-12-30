// =============================================================================
// demo.js — from an exercise in a plan to a movement the mannequin can play. No React.
//   demoOf(plan, entry) -> { at(t), total, props, view, up, note } or null
//     plan  = { exerciseId, side: 'left' | 'right' | 'both', rhythm?, startAngle, targetAngle }
//     entry = the exercise in the catalog (a physio-made one carries its recording: pose)
//     at(t) -> { pose, lay, at } (see scenes.js); it starts again after `total` seconds
//     note  = 'upright' | 'recorded': what the picture does not show, to be said next to it
//   null = too little is known to show this movement without guessing. Patients copy what they
//          see, so nothing is shown then, and the page says so.
// =============================================================================

import { fromRecording, mirrorMotion, poseAt, timing, toRecording } from '../body/motion.js'
import { demoMotion, proposeParts } from '../body/parts.js'
import { limitOf } from '../body/rig.js'
import { detectMovement, recordingFor, upgradeRecording } from '../pose/mannequin.js'
import { BACK, FRONT, SCENES, SEAT, SIDE, placed, soft, stand } from './scenes.js'

const REST = 0.7
const number = (v) => (v === '' || v == null ? NaN : Number(v))
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

export function demoOf(plan, entry) {
  const range = [number(plan.startAngle), number(plan.targetAngle)]
  if (!range.every((v) => Number.isFinite(v) && v >= 0 && v <= 180) || range[0] === range[1]) return null
  const hold = clamp(Number(plan.recognition?.holdSec ?? plan.holdSeconds ?? entry?.hold_seconds) || 0, 0, 5)
  const scene = Object.hasOwn(SCENES, plan.exerciseId) ? SCENES[plan.exerciseId] : null
  return scene ? builtIn(scene, plan, range, hold) : recorded(plan, entry, range, hold)
}

const between = (a, b, u) => ({ ...b, at: b.at.map((v, i) => a.at[i] + (v - a.at[i]) * u), pose: Object.fromEntries([...new Set([...Object.keys(a.pose), ...Object.keys(b.pose)])].map((k) => [k, (a.pose[k] ?? 0) + ((b.pose[k] ?? 0) - (a.pose[k] ?? 0)) * u])) })

// ---------- built-in exercises: posed from the plan's own angles ----------
function builtIn(scene, plan, range, hold) {
  const first = plan.side === 'left' ? 'l' : 'r', both = plan.side === 'both' && !scene.oneSide
  const turns = !both ? [[first]] : scene.legs === 'both' ? [['r', 'l']] : plan.rhythm === 'alternating' || scene.legs === 'turns' ? [['r'], ['l']] : [['r', 'l']]
  const go = clamp(Math.abs(range[1] - range[0]) / 48, 1.1, 2.3) * (scene.slow ?? 1), stay = Math.max(0.35, hold), one = REST + go + stay + go * 1.1
  const swap = turns.length > 1, figure = (u, sides) => scene.figure({ u, v: range[0] + (range[1] - range[0]) * u, sides, range, swap })
  const at = (t) => {
    const x = ((t % (one * turns.length)) + one * turns.length) % (one * turns.length), i = Math.floor(x / one), s = x - i * one
    if (swap && s < REST) return between(figure(0, turns[(i + 1) % 2]), figure(0, turns[i]), soft(s / REST)) // from one side to the other
    return figure(s < REST ? 0 : s < REST + go ? soft((s - REST) / go) : s < REST + go + stay ? 1 : soft(1 - (s - REST - go - stay) / (go * 1.1)), turns[i])
  }
  const props = scene.props?.({ sides: turns.flat(), range }) ?? []
  return { at, total: one * turns.length, peak: REST + go, props, view: (first === 'l' && !both ? -1 : 1) * scene.view, up: scene.up ?? 6, note: null, figure }
}

// ---------- physio-made exercises: the recording, on the side and up to the target of the plan ----------
const UNCLEAR = ['shoulder_elevation', 'hip_flexion_extension', 'wrist_flexion_extension'] // measured the same forwards and sideways, or both ways
function recorded(plan, entry, range, hold) {
  let rec = entry?.pose && upgradeRecording(entry.pose)
  if (!rec?.frames?.length || rec.frames.length < 2) { // an older one that was picked from a list
    const movement = entry?.movement ?? plan.movement
    if (!movement || UNCLEAR.includes(movement) || !entry?.position) return null
    rec = recordingFor({ position: entry.position, movement, side: plan.side === 'left' ? 'left' : 'right', startAngle: range[0], endAngle: range[1] })
  }
  const shown = proposeParts(rec).choice // what the recording itself shows: 'left' | 'right' | 'both' | 'alternating'
  let motion = fromRecording(rec)
  if (hold && !rec.times && shown !== 'alternating') motion = { ...motion, keys: motion.keys.map((k, i) => (i === motion.keys.length - 1 ? { ...k, hold } : k)) }
  const fits = scaled(motion, range, shown === 'alternating')
  if (fits) motion = fits
  if (shown === 'left') motion = mirrorMotion(motion) // one starting point: the right side
  motion = demoMotion(plan, { pose: toRecording(motion) }) // on the side, or both sides, of the plan
  if (!motion) return null

  const { at: times, total } = timing(motion), poses = Array.from({ length: 13 }, (_, i) => poseAt(motion, (total * i) / 12)).concat(motion.keys.map((k) => k.pose))
  const place = placing(entry?.position, poses), side = rec.view === 'front' ? -14 : -52, left = plan.side === 'left'
  return {
    at: (t) => { const x = ((t % (total + REST)) + total + REST) % (total + REST); return place.put(poseAt(motion, Math.max(0, x - REST))) },
    total: total + REST, peak: REST + times.at(-1).reach, props: place.props, view: place.view ?? (left ? -side : side), up: place.up ?? 6,
    note: place.upright ? 'upright' : fits ? null : 'recorded',
  }
}

// The whole movement made smaller or larger, so that its main joint goes from the plan's start to
// the plan's target. null when that does not come out right.
function scaled(motion, [from, to], turns) {
  const before = detectMovement({ view: 'side', side: 'r', frames: motion.keys.map((k) => k.pose) })
  if (!before) return null
  const size = (to - from) / (before.endAngle - before.startAngle), near = (a, b) => Math.abs(a - b) <= 4
  if (near(before.startAngle, from) && near(before.endAngle, to)) return motion
  if (size <= 0 || size > 1.25 || (turns && !near(before.startAngle, from))) return null
  const first = motion.keys[0].pose, shift = (from - before.startAngle) / (before.endAngle - before.startAngle)
  const peak = motion.keys.reduce((a, b) => { const d = (k) => Object.keys(first).reduce((s, x) => s + Math.abs(k.pose[x] - first[x]), 0); return d(b) > d(a) ? b : a }).pose
  const keys = motion.keys.map((k) => ({ ...k, pose: Object.fromEntries(Object.keys(k.pose).map((x) => [x, clamp(first[x] + (peak[x] - first[x]) * shift + (k.pose[x] - first[x]) * size, ...limitOf(x))])) }))
  const after = detectMovement({ view: 'side', side: 'r', frames: keys.map((k) => k.pose) })
  return after && after.movement === before.movement && near(after.startAngle, from) && near(after.endAngle, to) ? { ...motion, keys } : null
}

// Physiotherapists pose these exercises on an upright figure. Lay it down when that gives a
// possible picture (nothing sinks into the mat), otherwise show it upright and say so.
const LYING = {
  lying_back: { lay: [-90, 0], h: BACK, view: -62 }, lying_front: { lay: [90, 0], h: FRONT, view: -62 },
}
function placing(position, poses) {
  const upright = { put: stand, props: [] }
  if (position === 'sitting') {
    if (!poses.every((p) => ['r', 'l'].some((s) => p[s + 'Hip'] > 60 && p[s + 'Knee'] > 40))) return { ...upright, upright: true }
    return { put: (pose) => ({ pose, lay: [0, 0], at: [0, SEAT, 0] }), props: [{ kind: 'chair' }] }
  }
  const lying = LYING[position]
  if (lying || position === 'lying_side') {
    const top = poses.reduce((a, p) => ({ r: Math.max(a.r, p.rHipAbd, p.rShoulderAbd - 20), l: Math.max(a.l, p.lHipAbd, p.lShoulderAbd - 20) }), { r: 0, l: 0 })
    const l = lying ?? { lay: [0, top.r >= top.l ? -90 : 90], h: SIDE, view: 0 }
    const put = (pose) => ({ pose, lay: l.lay, at: [0, l.h, 0] })
    if (poses.some((p) => Object.values(placed(put(p))).some((v) => v.y < 4))) return { ...upright, upright: true }
    return { put, props: [{ kind: 'mat' }], view: l.view, up: 16 }
  }
  return upright
}
