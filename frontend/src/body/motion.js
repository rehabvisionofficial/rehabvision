// =============================================================================
// motion.js — a movement of the body: positions in order, with timing. No React, no three.js.
//   motion = { format, version, name, keys: [{ pose, move, hold }], back }
//     move = seconds to get to this position, hold = pause there, back = seconds to return
// The exercise format on the server keeps { view, side, frames, times }: none of the turning
// movements (rig.js EXTRA). toRecording() says what it would lose, and a
// local draft (this file's own versioned format, in this browser only) keeps everything.
// =============================================================================

import { MAX_FRAMES, POSE_KEYS, detectMovement, upgradeRecording } from '../pose/mannequin.js'
import { EXTRA, KEYS, limitOf } from './rig.js'

export const FORMAT = 'rehabvision-motion', VERSION = 1
export const STEP = 1.2 // seconds between two positions unless set: the speed of the current editor
export const START = Object.fromEntries(KEYS.map((k) => [k, k.endsWith('ShoulderAbd') ? 8 : 0])) // arms just clear of the hips
export const fit = (key, v) => { const [lo, hi] = limitOf(key); return Math.min(hi, Math.max(lo, Math.round(Number(v) || 0))) || 0 }
const seconds = (v, lo, hi, other) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 10) / 10)) : other)
const whole = (pose) => Object.fromEntries(KEYS.map((k) => [k, fit(k, pose?.[k] ?? 0)]))

export const newMotion = () => ({ format: FORMAT, version: VERSION, name: '', keys: [{ pose: { ...START }, move: 0, hold: 0 }, { pose: { ...START }, move: STEP, hold: 0 }], back: STEP })

// ---------- time ----------
export function timing(m) {
  let t = 0
  const at = m.keys.map((k, i) => { if (i) t += k.move; const reach = t; t += k.hold; return { reach, leave: t } })
  return { at, total: t + m.back }
}
// Every joint moves smoothly through the positions, never past them, and stands still at pauses and at both ends
export function poseAt(m, time) {
  const { at, total } = timing(m), n = m.keys.length, t = Math.min(total, Math.max(0, time))
  const still = at.findIndex((a) => t >= a.reach && t <= a.leave)
  if (still >= 0) return { ...m.keys[still].pose }
  let i = at.findIndex((a, j) => t > a.leave && (j === n - 1 || t < at[j + 1].reach))
  const last = i === n - 1, a = m.keys[i].pose, b = m.keys[last ? 0 : i + 1].pose
  const span = last ? m.back : m.keys[i + 1].move, u = (t - at[i].leave) / span
  const speed = (j, k) => { // of joint k while passing position j
    if (last || j <= 0 || j >= n - 1 || m.keys[j].hold > 0) return 0
    const p = (m.keys[j].pose[k] - m.keys[j - 1].pose[k]) / m.keys[j].move, q = (m.keys[j + 1].pose[k] - m.keys[j].pose[k]) / m.keys[j + 1].move
    return p * q > 0 ? (2 * p * q) / (p + q) : 0
  }
  const u2 = u * u, u3 = u2 * u
  return Object.fromEntries(KEYS.map((k) => [k, a[k] === b[k] ? a[k]
    : (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * span * speed(i, k) + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * span * speed(i + 1, k)]))
}

// ---------- changes (each gives a new motion) ----------
const patch = (m, i, x) => ({ ...m, keys: m.keys.map((k, j) => (j === i ? { ...k, ...x } : k)) })
export const setAngle = (m, i, key, v) => patch(m, i, { pose: { ...m.keys[i].pose, [key]: fit(key, v) } })
export const setPose = (m, i, pose) => patch(m, i, { pose: whole(pose) })
export const setTime = (m, i, what, v) => (what === 'back' ? { ...m, back: seconds(v, 0.3, 20, m.back) } : patch(m, i, { [what]: what === 'hold' ? seconds(v, 0, 60, m.keys[i].hold) : seconds(v, 0.3, 20, m.keys[i].move) }))
export function insertAt(m, time) { // a new position on the way, without changing the total time
  if (m.keys.length >= MAX_FRAMES) return null
  const { at } = timing(m), last = at.length - 1
  const i = at.findIndex((a, j) => j < last && time >= a.leave + 0.3 && time <= at[j + 1].reach - 0.3)
  if (i < 0) return null
  const move = Math.round((time - at[i].leave) * 10) / 10, rest = Math.round((m.keys[i + 1].move - move) * 10) / 10
  const keys = [...m.keys]
  keys.splice(i + 1, 1, { pose: whole(poseAt(m, time)), move, hold: 0 }, { ...m.keys[i + 1], move: rest })
  return { motion: { ...m, keys }, index: i + 1 }
}
export function removeKey(m, i) {
  if (m.keys.length <= 2) return m
  const keys = m.keys.filter((_, j) => j !== i)
  if (i === 0) keys[0] = { ...keys[0], move: 0 }
  return { ...m, keys }
}
const flip = (k) => (k.startsWith('trunk') ? k : (k[0] === 'r' ? 'l' : 'r') + k.slice(1))
export const mirror = (pose) => Object.fromEntries(KEYS.map((k) => [k, k === 'trunkSide' || k === 'trunkTwist' ? -pose[k] || 0 : pose[flip(k)]]))
export const mirrorMotion = (m) => ({ ...m, keys: m.keys.map((k) => ({ ...k, pose: mirror(k.pose) })) })
export const copySide = (pose, side) => Object.fromEntries(KEYS.map((k) => [k, k.startsWith('trunk') || k[0] === side ? pose[k] : pose[side + k.slice(1)]]))

// ---------- what moves, and what the camera can follow ----------
export function moving(m, least = 5) {
  return KEYS.map((key) => { const v = m.keys.map((k) => k.pose[key]), from = v[0], to = v.reduce((a, b) => (Math.abs(b - from) > Math.abs(a - from) ? b : a), from); return { key, from, to } })
    .filter((x) => Math.abs(x.to - x.from) >= least).sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))
}

// ---------- to and from the exercise format ----------
const usual = (m) => m.back === STEP && m.keys.every((k, i) => (!i || k.move === STEP) && !k.hold)
export function toRecording(m, before = {}) {
  const frames = m.keys.map((k) => Object.fromEntries(POSE_KEYS.map((p) => [p, k.pose[p]])))
  const found = detectMovement({ frames, side: 'r', view: 'side' }), main = moving(m).find((x) => POSE_KEYS.includes(x.key))
  return { view: main ? (main.key.endsWith('Abd') ? 'front' : 'side') : before.view ?? 'side', side: found ? (found.side === 'left' ? 'l' : 'r') : before.side ?? 'r', frames,
    ...(usual(m) ? {} : { times: { move: m.keys.map((k) => k.move), hold: m.keys.map((k) => k.hold), back: m.back } }) }
}
export function lostIn(m) { // what the exercise format cannot keep
  return {
    turns: EXTRA.filter((k) => m.keys.some((x) => x.pose[k] !== 0)),
  }
}
export function fromRecording(rec) {
  const { frames } = upgradeRecording(rec)
  if (frames.length < 2) return frames.length ? { ...newMotion(), keys: [frames[0], frames[0]].map((pose, i) => ({ pose: whole(pose), move: i ? STEP : 0, hold: 0 })) } : newMotion()
  const x = rec.times?.move?.length === frames.length ? rec.times : null
  return { ...newMotion(), back: seconds(x?.back, 0.3, 20, STEP), keys: frames.map((pose, i) => ({ pose: whole(pose), move: i ? seconds(x?.move[i], 0.3, 20, STEP) : 0, hold: seconds(x?.hold?.[i], 0, 60, 0) })) }
}

// ---------- local drafts ----------
export function readMotion(x) { // anything read back is checked: null if it is not a motion of this version
  if (x?.format !== FORMAT || x.version !== VERSION || !Array.isArray(x.keys) || x.keys.length < 2 || x.keys.length > MAX_FRAMES || x.keys.some((k) => !k?.pose || typeof k.pose !== 'object')) return null
  return { format: FORMAT, version: VERSION, name: String(x.name ?? '').slice(0, 80), back: seconds(x.back, 0.3, 20, STEP),
    keys: x.keys.map((k, i) => ({ pose: whole(k.pose), move: i ? seconds(k.move, 0.3, 20, STEP) : 0, hold: seconds(k.hold, 0, 60, 0) })) }
}
const SHELF = 'rv-motion-drafts-v1'
export function drafts(store = globalThis.localStorage) {
  try { return JSON.parse(store.getItem(SHELF) ?? '[]').flatMap((d) => { const motion = readMotion(d.motion); return motion && d.id ? [{ id: String(d.id), at: d.at, motion }] : [] }) } catch { return [] }
}
export function saveDraft(motion, id, store = globalThis.localStorage) {
  const list = drafts(store), d = { id: id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), motion: readMotion(motion) }
  store.setItem(SHELF, JSON.stringify([d, ...list.filter((x) => x.id !== d.id)]))
  return d.id
}
export const removeDraft = (id, store = globalThis.localStorage) => store.setItem(SHELF, JSON.stringify(drafts(store).filter((d) => d.id !== id)))
