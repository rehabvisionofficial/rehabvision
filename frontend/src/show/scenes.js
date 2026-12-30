// =============================================================================
// scenes.js — how the mannequin does each built-in exercise. No React, no drawing.
// A scene follows the "setup" and "ideal form" of the exercise in the catalog and is built
// around the joint angle that is measured, so it shows the angles of the plan it is given. (The camera
// reads shoulders and hips a few degrees off: it draws the trunk from hip to shoulder, and shoulders are wider.)
//
//   SCENES[exerciseId] = {
//     figure({ v, u, sides, range }) -> { pose, lay, at }
//       v = the measured angle now, u = 0 (start) to 1 (target), sides = the sides that move: 'r', 'l'
//       range = [start, target] of the plan
//       pose = joint angles (body/rig.js); lay = how the body lies, degrees; at = where the pelvis is
//     view   = camera direction, degrees around the body (for the right side; mirrored for the left)
//     props  = what stands around it: see props.js
//     legs   = 'both' when both legs always work together, 'turns' when one leg has to carry
//   }
// Everything is a starting point drawn by the developers: a physiotherapist should review it.
// =============================================================================

import { Vector3 } from 'three'
import { LEN, joints, rig } from '../body/rig.js'

const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI
const sin = (d) => Math.sin(rad(d)), cos = (d) => Math.cos(rad(d))
const mix = (a, b, t) => a + (b - a) * t
export const soft = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x) }
const other = (s) => (s === 'r' ? 'l' : 'r')
const on = (s, angles) => Object.fromEntries(Object.entries(angles).map(([k, v]) => [s + k, v]))
const pair = (angles) => ({ ...on('r', angles), ...on('l', angles) })
const each = (sides, angles) => Object.assign({}, ...sides.map((s) => on(s, angles)))
// the x between lo and hi where a rising f becomes 0
function solve(f, lo, hi) { for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m } return (lo + hi) / 2 }

// ---------- where the body is ----------
// Standing: the lowest foot is on the floor, and the feet that carry the body do not slide
// (carry = the leg that carries, when the other one is lifted)
export function stand(pose, carry) {
  const { bones, floor } = rig(pose), feet = ['r', 'l'].map((s) => {
    const a = new Vector3().setFromMatrixPosition(bones[s + 'foot'])
    const low = Math.min(...[LEN.toe - 6, 5 - LEN.heel].map((z) => new Vector3(0, -LEN.sole, z).applyMatrix4(bones[s + 'foot']).y))
    return { low, w: carry ? Number(s === carry) : Math.exp(-low / 5), x: a.x - (s === 'r' ? -LEN.hipX : LEN.hipX), z: a.z }
  }), all = feet[0].w + feet[1].w
  return { pose, lay: [0, 0], at: [-(feet[0].x * feet[0].w + feet[1].x * feet[1].w) / all, floor - (carry ? feet[carry === 'r' ? 0 : 1].low : 0), -(feet[0].z * feet[0].w + feet[1].z * feet[1].w) / all] }
}
export const SEAT = LEN.shin + LEN.sole // height of the hips when thighs are level and feet are flat
const sit = (pose) => ({ pose, lay: [0, 0], at: [0, SEAT, 0] })
// Half the depth of the body lying on its back, front and side
export const BACK = 26, FRONT = 27, SIDE = 38
const back = (pose) => ({ pose, lay: [-90, 0], at: [0, BACK, 0] })
const front = (pose) => ({ pose, lay: [90, 0], at: [0, FRONT, 0] })
const TILT = 9 // on the side: the shoulders are wider than the hips, so the trunk rises a little
const flank = (pose, s) => ({ pose, lay: [0, s === 'r' ? -90 : 90], at: [0, SIDE, 0] })

// ---------- resting positions ----------
const ARMS = pair({ ShoulderAbd: 7, Elbow: 6, Forearm: 80, Fingers: 12 })
// The arm that brings the wrist to a point: [forward, down] from the shoulder; the hand lies level, palm down
function handAt(z, down) {
  const d = Math.min(LEN.upper + LEN.fore - 0.01, Math.hypot(z, down)), elbow = 180 - deg(Math.acos((LEN.upper ** 2 + LEN.fore ** 2 - d * d) / (2 * LEN.upper * LEN.fore)))
  const shoulder = deg(Math.atan2(z, down)) - deg(Math.acos((LEN.upper ** 2 + d * d - LEN.fore ** 2) / (2 * LEN.upper * d)))
  return { Shoulder: shoulder, Elbow: elbow, Wrist: -Math.max(0, Math.min(65, 84 - shoulder - elbow)) }
}
const ON_THIGHS = pair({ ShoulderAbd: 1, ...handAt(34, LEN.shoulderY - 25), Forearm: 150, Fingers: 14 })
const SITTING = { ...pair({ Hip: 90, Knee: 90, HipAbd: 6 }), ...ON_THIGHS }
const FLAT_ARMS = pair({ ShoulderAbd: 12, Shoulder: -7, Forearm: 120, Fingers: 8 })
const hold = (s) => on(s, { ShoulderAbd: 14, Shoulder: 30, Elbow: 52, Forearm: 90, Fingers: 62 }) // a hand on the support

// Lying on the back: the hip angle at which the foot rests on the mat, for a knee bent by k
const lowest = (hip, k, ankle) => { const g = hip - k + ankle; return LEN.thigh * sin(hip) + LEN.shin * sin(hip - k) + Math.min(...[[-26, -12], [-26, 46], [-4, -12]].map(([y, z]) => -y * sin(g) + z * cos(g))) }
const heelDown = (k, ankle = 0) => solve((h) => BACK + lowest(h, k, ankle), -20, 100)
const straightLeg = () => ({ Hip: heelDown(0), Knee: 0 })
// ... and with the foot flat on the mat
const BENT = 45
function footFlat(hip) { const k = hip + deg(Math.asin(Math.min(1, (LEN.thigh * sin(hip) + BACK - LEN.sole) / LEN.shin))); return { Hip: hip, Knee: k, Ankle: k - hip - 90 } }
// Lying on the front: legs resting, feet pointed
const proneHip = () => solve((h) => { const g = h - 48; return LEN.thigh * sin(h) + LEN.shin * sin(h) + Math.max(26 * sin(g) + 46 * cos(g), 26 * sin(g) - 12 * cos(g)) - FRONT }, -20, 20)

// A leg between the hip and an ankle that is given: [forward, up] from the hip, in degrees from straight down
function reach(z, y) {
  const r = Math.min(LEN.thigh + LEN.shin - 0.01, Math.hypot(z, y)), knee = 180 - deg(Math.acos((LEN.thigh ** 2 + LEN.shin ** 2 - r * r) / (2 * LEN.thigh * LEN.shin)))
  return { thigh: deg(Math.atan2(z, -y)) + deg(Math.acos((LEN.thigh ** 2 + r * r - LEN.shin ** 2) / (2 * LEN.thigh * r))), knee }
}
// Standing on flat feet with bent knees: the shin leans by a, the trunk by t
const squat = (k, a, t) => stand({ ...ARMS, trunk: t, ...pair({ Knee: k, Hip: t + k - a, Ankle: a, HipAbd: 3 }) })

// ---------- the bridge: shoulders and feet stay, the hips rise until the trunk and thigh make the angle ----------
function bridge(v, most) {
  const foot = footFlat(Math.min(75, Math.max(20, most))), wide = LEN.thigh * cos(foot.Hip) + LEN.shin * cos(foot.Knee - foot.Hip) // hip to ankle along the mat, lying flat
  const top = 105 // shoulders above the hips
  const try_ = (t) => {
    const pose = { ...FLAT_ARMS, trunkBend: 0.55 * t, rShoulder: -7 - 0.45 * t, lShoulder: -7 - 0.45 * t }, { bones } = rig(pose, { ground: false }), a = rad(-90 - t)
    const place = (p) => [p.z * Math.cos(a) + p.y * Math.sin(a), p.y * Math.cos(a) - p.z * Math.sin(a)] // [along the mat, up]
    const spot = (b, y, z) => place(new Vector3(0, y, z).applyMatrix4(bones[b])), low = Math.min(spot('chest', 108, -22)[1], spot('head', 158, -20)[1])
    const shoulder = place(new Vector3(0, LEN.shoulderY, 0).applyMatrix4(bones.chest)), at = [-top - shoulder[0], -low]
    const leg = reach(wide - at[0], LEN.sole - at[1])
    // thigh: degrees from straight down in the room -> from the trunk
    const hip = leg.thigh - (90 + t), h = [Math.sin(rad(leg.thigh)), -Math.cos(rad(leg.thigh))], bent = 180 - deg(Math.acos(Math.min(1, Math.max(-1, (shoulder[0] * h[0] + shoulder[1] * h[1]) / Math.hypot(...shoulder)))))
    return { bent: hip < 0 ? -bent : bent, body: { pose: { ...pose, ...pair({ Hip: hip, Knee: leg.knee, Ankle: leg.knee - hip - 90 - t, HipAbd: 3 }) }, lay: [-90 - t, 0], at: [0, at[1], at[0]] } }
  }
  const t = solve((x) => v - try_(x).bent, -2, 40)
  return try_(t).body
}

// ---------- the wall push-up: feet and hands stay, the straight body leans as far as the elbows bend ----------
const arm = (e) => Math.sqrt(LEN.upper ** 2 + LEN.fore ** 2 + 2 * LEN.upper * LEN.fore * cos(e))
const up = LEN.sole, tall = LEN.thigh + LEN.shin + LEN.shoulderY // ankle to shoulder
const LEAN = 13
export const pushUpWrist = (range) => [tall * sin(LEAN) + arm(Math.min(...range)), up + tall * cos(LEAN)] // [forward of the ankles, height]
function pushUp(v, range) {
  const [z, y] = pushUpWrist(range), gap = (t) => Math.hypot(z - tall * sin(t), y - up - tall * cos(t)), t = solve((x) => arm(v) - gap(x), LEAN - 2, 45)
  const dir = deg(Math.atan2(z - tall * sin(t), -(y - up - tall * cos(t)))), f = dir + t - deg(Math.atan2(LEN.fore * sin(v), LEN.upper + LEN.fore * cos(v)))
  return { pose: { trunk: t, ...pair({ Ankle: t, HipAbd: 2, Shoulder: f, ShoulderAbd: 0, Elbow: v, Forearm: 150, Wrist: -Math.min(70, 180 - (f + v - t)) }) }, lay: [0, 0], at: [0, up + (LEN.thigh + LEN.shin) * cos(t), (LEN.thigh + LEN.shin) * sin(t)] }
}

// ---------- sliding down a wall: the back stays upright, the feet stay a foot's length in front ----------
const AHEAD = 56
function wallSquat(k) {
  const h = solve((x) => LEN.thigh * sin(x) + LEN.shin * sin(x - k) - AHEAD, -10, 110)
  return { pose: { ...ARMS, ...pair({ Hip: h, Knee: k, Ankle: k - h, HipAbd: 3 }), ...pair({ Shoulder: -3 }) }, lay: [0, 0], at: [0, LEN.sole + LEN.thigh * cos(h) + LEN.shin * cos(h - k), 0] }
}

// ---------- standing up from a chair: first the trunk leans, then the legs push ----------
const BEHIND = 10 // feet a little behind the knees
export const chairFor = (k) => LEN.sole + LEN.shin * cos(BEHIND) + LEN.thigh * cos(k - BEHIND)
function standUp(u, [from, to]) {
  const down = from >= to, [a, b, w] = down ? [from, to, u] : [to, from, 1 - u] // also when a plan is written the other way round
  const rise = soft((w - 0.25) / 0.75), k = mix(a, b, rise), lean = w < 0.3 ? 34 * soft(w / 0.3) : mix(34, Math.min(10, b * 0.4), soft((w - 0.3) / 0.7))
  const ankle = mix(BEHIND, Math.min(8, b * 0.4), rise) + 9 * Math.sin(Math.PI * rise)
  const f = squat(k, ankle, lean)
  return { ...f, pose: { ...f.pose, ...pair({ ShoulderAbd: mix(1, 6, rise), Shoulder: mix(ON_THIGHS.rShoulder, 4, rise) + lean * 0.5, Elbow: mix(ON_THIGHS.rElbow, 8, rise), Wrist: mix(ON_THIGHS.rWrist, 0, rise), Forearm: mix(150, 85, rise) }) } }
}

const raise = (v, plane) => (plane === 90 ? { Shoulder: v, ShoulderAbd: 0 } : plane === 0 ? { Shoulder: 0, ShoulderAbd: v } : { Shoulder: deg(Math.asin(sin(v) * sin(plane))), ShoulderAbd: deg(Math.atan2(sin(v) * cos(plane), cos(v))) })
// One leg works: the other hand is on a support. In turns the support cannot change sides, so there is one
// for each hand: a bar in front, or one on each side when the knee comes up in front.
const FRONT_BAR = { ...hold('r'), ...hold('l'), ...pair({ ShoulderAbd: 4, Forearm: 140 }) }
const grip = (s, swap, bar) => (!swap ? { ...ARMS, ...hold(other(s)) } : bar === 'front' ? { ...ARMS, ...FRONT_BAR } : { ...ARMS, ...hold('r'), ...hold('l') })
const rail = (sides, bar) => (sides.length < 2 ? [{ kind: 'rail', hand: other(sides[0]) }] : bar === 'front' ? [{ kind: 'rail', hand: 'both' }] : ['r', 'l'].map((hand) => ({ kind: 'rail', hand })))

export const SCENES = {
  // ---------- lying on the back ----------
  supine_heel_slide: { view: -62, up: 16, props: () => [{ kind: 'mat' }, { kind: 'pillow' }], figure: ({ v, sides }) => back({ ...FLAT_ARMS, ...pair(straightLeg()), ...each(sides, { Hip: heelDown(v), Knee: v }) }) },
  supine_straight_leg_raise: { legs: 'turns', view: -66, up: 14, props: () => [{ kind: 'mat' }, { kind: 'pillow' }], figure: ({ v, sides }) => back({ ...FLAT_ARMS, ...pair(footFlat(BENT)), ...each(sides, { Hip: v, Knee: 0, Ankle: 5 }) }) },
  short_arc_quad: { legs: 'turns', view: -66, up: 14, props: ({ sides }) => [{ kind: 'mat' }, { kind: 'pillow' }, { kind: 'roll', sides }], figure: ({ v, sides, range }) => back({ ...FLAT_ARMS, ...pair(footFlat(BENT)), ...each(sides, { Hip: Math.max(6, heelDown(Math.max(...range))), Knee: v, Ankle: 6 }) }) },
  glute_bridge: { legs: 'both', view: -70, up: 12, props: () => [{ kind: 'mat' }], figure: ({ v, range }) => bridge(v, Math.max(...range)) },
  supine_shoulder_flexion: { view: -66, up: 16, props: () => [{ kind: 'mat' }, { kind: 'pillow' }], figure: ({ v, sides }) => back({ ...FLAT_ARMS, ...pair(footFlat(BENT)), ...each(sides, { ...raise(v, 90), Elbow: 0, Forearm: 90 }) }) },
  // ---------- on the front and on the side ----------
  prone_knee_flexion: { view: -66, up: 16, props: () => [{ kind: 'mat' }], figure: ({ v, sides }) => front({ ...pair({ ShoulderAbd: 128, Shoulder: 8, ShoulderRot: -90, Elbow: 104, Hip: proneHip(), Ankle: -48 }), ...each(sides, { Knee: v, Ankle: -48 + 40 * soft(v / 45) }) }) },
  side_lying_hip_abduction: { oneSide: true, view: -14, up: 27, props: ({ sides }) => [{ kind: 'mat' }, { kind: 'pillow', under: other(sides[0]) }], figure: ({ v, sides: [s] }) => { const o = other(s); return flank({ trunkSide: s === 'r' ? -TILT : TILT, ...on(o, { Hip: 28, Knee: 50, Shoulder: 112, Elbow: 96, ShoulderAbd: 0, Forearm: 60 }), ...on(s, { HipAbd: v, Shoulder: 52, ShoulderAbd: 0, ShoulderRot: 66, Elbow: 84, Forearm: 130, Wrist: -30 }) }, s) } },
  // ---------- sitting ----------
  seated_knee_extension: { view: -52, up: 7, props: () => [{ kind: 'chair' }], figure: ({ v, sides }) => sit({ ...SITTING, ...each(sides, { Knee: v, Ankle: 4 }) }) },
  seated_elbow_flexion: { view: -48, up: 7, props: () => [{ kind: 'chair' }], figure: ({ v, sides }) => sit({ ...SITTING, ...each(sides, { Shoulder: 0, ShoulderAbd: 6, Elbow: v, Forearm: 0 }) }) },
  seated_shoulder_flexion: { view: -50, up: 7, props: () => [{ kind: 'chair' }], figure: ({ v, sides }) => sit({ ...SITTING, ...each(sides, { ...raise(v, 90), Elbow: 0, Forearm: 90 }) }) },
  seated_marching: { legs: 'turns', view: -50, up: 7, props: () => [{ kind: 'chair' }], figure: ({ v, sides }) => sit({ ...SITTING, ...pair({ Shoulder: -4, ShoulderAbd: 11, Elbow: 8, Forearm: 90 }), ...each(sides, { Hip: v, Knee: Math.min(110, Math.max(80, v)) }) }) },
  sit_to_stand: { legs: 'both', slow: 1.7, view: -58, up: 7, props: ({ range }) => [{ kind: 'chair', hip: chairFor(Math.max(...range)) }], figure: ({ u, range }) => standUp(u, range) },
  // ---------- standing ----------
  standing_shoulder_forward_flexion: { view: -50, figure: ({ v, sides }) => stand({ ...ARMS, ...each(sides, { ...raise(v, 90), Elbow: 0, Forearm: 90 }) }) },
  standing_shoulder_abduction: { view: -14, figure: ({ v, sides }) => stand({ ...ARMS, ...each(sides, { ...raise(v, 0), Elbow: 0, Forearm: 0 }) }) },
  standing_shoulder_scaption: { view: -26, figure: ({ v, sides }) => stand({ ...ARMS, ...each(sides, { ...raise(v, 30), Elbow: 0, Forearm: 25 }) }) },
  standing_shoulder_extension: { view: -62, figure: ({ v, sides }) => stand({ ...ARMS, ...each(sides, { Shoulder: -v, ShoulderAbd: 0, Elbow: 0, Forearm: 90 }) }) },
  standing_bicep_curl: { view: -46, props: ({ sides }) => [{ kind: 'weight', sides }], figure: ({ v, sides }) => stand({ ...ARMS, ...each(sides, { ShoulderAbd: 6, Elbow: v, Forearm: 0, Fingers: 78 }) }) },
  standing_hip_abduction: { legs: 'turns', view: -12, props: ({ sides }) => rail(sides, 'front'), figure: ({ v, sides: [s], swap }) => stand({ ...grip(s, swap, 'front'), ...on(s, { HipAbd: v }) }, other(s)) },
  standing_hip_flexion: { legs: 'turns', view: -56, props: ({ sides }) => rail(sides, 'beside'), figure: ({ v, sides: [s], swap }) => stand({ ...grip(s, swap, 'beside'), ...on(s, { Hip: v, Knee: Math.min(120, v * 1.02), Ankle: 0 }) }, other(s)) },
  standing_hip_extension: { legs: 'turns', view: -62, props: () => [{ kind: 'rail', hand: 'both' }], figure: ({ v, sides: [s] }) => stand({ ...FRONT_BAR, ...on(s, { Hip: -v, Ankle: Math.min(20, v) }) }, other(s)) },
  standing_knee_flexion: { legs: 'turns', view: -58, props: ({ sides }) => rail(sides, 'front'), figure: ({ v, sides: [s], swap }) => stand({ ...grip(s, swap, 'front'), ...on(s, { Knee: v, Ankle: mix(20, -4, soft((v - 20) / 45)) }) }, other(s)) },
  mini_squat: { legs: 'both', view: -56, figure: ({ v }) => { const f = squat(v, v * 0.36, v * 0.5); return { ...f, pose: { ...f.pose, ...pair({ Shoulder: v * 0.9, ShoulderAbd: 5, Elbow: 6, Forearm: 90 }) } } } },
  wall_squat: { legs: 'both', view: -60, props: () => [{ kind: 'wall', side: 'back' }], figure: ({ v }) => wallSquat(v) },
  wall_push_up: { legs: 'both', view: -108, props: ({ range }) => [{ kind: 'wall', side: 'front', at: pushUpWrist(range)[0] + 8 }], figure: ({ v, range }) => pushUp(v, range) },
}

// Where the joints are in the room, for tests and for the camera
export function placed({ pose, lay, at }) {
  const { bones } = rig(pose, { ground: false }), j = joints(bones), a = new Vector3(1, 0, 0), b = new Vector3(0, 0, 1), go = (v) => v.applyAxisAngle(b, rad(lay[1])).applyAxisAngle(a, rad(lay[0])).add(new Vector3(...at))
  return { ...Object.fromEntries(Object.entries(j).map(([k, v]) => [k, go(v)])), head: go(new Vector3(0, 184, 0).applyMatrix4(bones.head)), ...Object.fromEntries(['r', 'l'].flatMap((s) => [[s + 'Heel', go(new Vector3(0, -LEN.sole, -LEN.heel).applyMatrix4(bones[s + 'foot']))], [s + 'Toe', go(new Vector3(0, -LEN.sole, LEN.toe).applyMatrix4(bones[s + 'foot']))], [s + 'Tip', go(new Vector3(0, -44, 0).applyMatrix4(bones[s + 'hand']))]])) }
}
