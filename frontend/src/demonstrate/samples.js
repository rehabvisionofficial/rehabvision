// samples.js — made-up demonstrations: the 3D body's own joints as if a camera had read them.
// No person, no recording. Used to try the feature without a camera, and by the tests.

import { Vector3 } from 'three'
import { joints, rig } from '../body/rig.js'

const roll = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x) } // the same "random" every time
const gauss = (n) => Math.sqrt(-2 * Math.log(roll(n) + 1e-9)) * Math.cos(2 * Math.PI * roll(n + 0.5))
const SCALE = 1 / 205 // the figure is 368 high: 1.8 m

// One reading: { t, image, world, width, height } from a pose of the figure
export function reading(pose, { t = 0, yaw = 0, hidden = [], noise = 0, seed = 0, width = 640, height = 480, mirrored = false } = {}) {
  const { bones } = rig(pose), j = joints(bones), at = (b, x, y, z) => new Vector3(x, y, z).applyMatrix4(bones[b]), p = new Array(33)
  const put = (i, v) => { p[i] = v }
  for (const [s, o, sign] of [['l', 0, 1], ['r', 1, -1]]) {
    put(11 + o, j[s + 'Shoulder']); put(13 + o, j[s + 'Elbow']); put(15 + o, j[s + 'Wrist']); put(17 + o, at(s + 'hand', -sign * 5, -32, 0)); put(19 + o, at(s + 'hand', 0, -36, 0)); put(21 + o, at(s + 'hand', sign * 11, -18, 3))
    put(23 + o, j[s + 'Hip']); put(25 + o, j[s + 'Knee']); put(27 + o, j[s + 'Ankle']); put(29 + o, at(s + 'foot', 0, -12, -13)); put(31 + o, at(s + 'foot', 0, -12, 38))
  }
  const head = [[0, 150, 21], [3, 156, 19], [6, 156, 18], [9, 156, 16], [-3, 156, 19], [-6, 156, 18], [-9, 156, 16], [16, 150, 0], [-16, 150, 0], [4, 141, 18], [-4, 141, 18]]
  head.forEach((v, i) => put(i, at('chest', ...v)))
  const mid = j.lHip.clone().add(j.rHip).multiplyScalar(0.5), a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  const world = p.map((v, i) => { const x = (v.x - mid.x) * SCALE, y = -(v.y - mid.y) * SCALE, z = -(v.z - mid.z) * SCALE, n = (k) => gauss(seed * 331 + i * 7 + k) * noise; return { x: x * c + z * s + n(1), y: y + n(2), z: -x * s + z * c + n(3) * 1.6 } })
  const zoom = Math.min(height / 2.25, width / 1.6), floor = -mid.y * SCALE, seen = (i) => (hidden.includes(i) ? 0.12 : 0.98)
  const image = world.map((v, i) => ({ x: 0.5 + ((mirrored ? -1 : 1) * v.x * zoom) / width, y: 0.94 + ((v.y + floor) * zoom) / height, z: (v.z * zoom) / width, visibility: seen(i) }))
  const f = { t, width, height, image, world: world.map((v, i) => ({ ...v, x: mirrored ? -v.x : v.x, visibility: seen(i) })) }
  if (mirrored) for (const list of [f.image, f.world]) for (const [m, n] of [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], ...Array.from({ length: 11 }, (_, i) => [11 + 2 * i, 12 + 2 * i])]) [list[m], list[n]] = [list[n], list[m]] // a mirror picture: the model names the sides the other way round
  return f
}

const STAND = { rShoulderAbd: 10, lShoulderAbd: 10, rElbow: 10, lElbow: 10, rHipAbd: 5, lHipAbd: 5 }
// reps: [seconds out, pause, seconds back, rest after it, how much of the full movement]
const plan = (reps, first = 1.2) => {
  let t = first; const parts = reps.map(([go, hold, back, rest, size = 1]) => { const a = t; t += go + hold + back + rest; return { a, b: a + go, c: a + go + hold, d: a + go + hold + back, size } })
  const soft = (u) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)))
  return { length: t, turn: (x) => parts.findLastIndex((p) => x >= p.a - 0.01), share: (x) => { for (const p of parts) if (x >= p.a && x <= p.d) return p.size * (x < p.b ? soft((x - p.a) / (p.b - p.a)) : x <= p.c ? 1 : soft((p.d - x) / (p.d - p.c))); return 0 } }
}
const THREE = [[1.2, 0, 1.4, 0.6], [1.2, 0, 1.4, 0.6], [1.2, 0, 1.4, 0.8]]
const between = (a, b) => (u) => { const o = { ...STAND, ...a }; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = (o[k] ?? 0) + ((b[k] ?? o[k] ?? 0) - (o[k] ?? 0)) * u; return o }
const curl = between({ rElbow: 10 }, { rElbow: 125 })
const squat = between({}, { rHip: 90, lHip: 90, rKnee: 88, lKnee: 88, rAnkle: 24, lAnkle: 24, trunk: 26 })

const FAST = Array.from({ length: 6 }, () => [0.5, 0, 0.5, 0.02]), TURNS = plan(Array.from({ length: 6 }, () => [0.9, 0, 0.9, 0.2]))
const inTurns = (p, right) => { const left = Object.fromEntries(Object.entries(right).map(([k, v]) => [`l${k.slice(1)}`, v])), r = between({}, right), l = between({}, left); return (u, t) => (Math.max(0, p.turn(t)) % 2 ? l(u) : r(u)) }
const CURLED = { rElbow: 130, lElbow: 130 }, up = between({}, CURLED), press = between(CURLED, { rElbow: 15, lElbow: 15, rShoulderAbd: 165, lShoulderAbd: 165 })

// within: a quick movement without a rest is read a few degrees too small at both ends, because the reading is smoothed
// truth: what was really shown, for the tests and for the accuracy table
export const SAMPLES = {
  curl: { label: 'Right arm curl, three repetitions', yaw: -60, plan: plan(THREE), pose: curl, truth: { movement: 'elbow_flexion', side: 'right', start: 10, end: 125, reps: 3 } },
  raise: { label: 'Both arms to the side', plan: plan([[1.5, 0.8, 1.6, 0.6], [1.5, 0.8, 1.6, 0.6], [1.5, 0.8, 1.6, 0.8]]), pose: between({}, { rShoulderAbd: 92, lShoulderAbd: 92 }), truth: { movement: 'shoulder_elevation', side: 'both', start: 10, end: 92, reps: 3 } },
  squat: { label: 'Squat', yaw: -45, plan: plan([[1.6, 0.2, 1.4, 0.6], [1.6, 0.2, 1.4, 0.6], [1.6, 0.2, 1.4, 0.8]]), pose: squat, truth: { movement: 'knee_flexion', side: 'either', start: 0, end: 88, reps: 3 } },
  forward: { label: 'Left arm forward and overhead', yaw: 50, plan: plan([[1.6, 0, 1.6, 0.6], [1.6, 0, 1.6, 0.6], [1.6, 0, 1.6, 0.8]]), pose: between({}, { lShoulder: 150 }), truth: { movement: 'shoulder_elevation', side: 'left', start: 10, end: 149, reps: 3 } },
  legout: { label: 'Left leg out to the side', plan: plan(THREE), pose: between({}, { lHipAbd: 38 }), truth: { movement: 'hip_abduction', side: 'left', reps: 3 } },
  speeds: { label: 'Curl at changing speed', yaw: -60, plan: plan([[0.7, 0, 0.8, 0.4], [2.4, 0, 2.6, 0.5], [1.2, 0, 1.3, 0.8]]), pose: curl, truth: { movement: 'elbow_flexion', side: 'right', start: 10, end: 125, reps: 3 } },
  partial: { label: 'Curl with two half repetitions', yaw: -60, plan: plan([[1.2, 0, 1.4, 0.6], [0.8, 0, 0.9, 0.5, 0.45], [1.2, 0, 1.4, 0.6], [0.8, 0, 0.9, 0.5, 0.5], [1.2, 0, 1.4, 0.8]]), pose: curl, truth: { movement: 'elbow_flexion', side: 'right', start: 10, end: 125, reps: 3, left: 2 } },
  pause: { label: 'Curl with a long pause', yaw: -60, plan: plan([[1.2, 0, 1.4, 0.5], [1.2, 0, 1.4, 6], [1.2, 0, 1.4, 0.8]]), pose: curl, truth: { movement: 'elbow_flexion', side: 'right', start: 10, end: 125, reps: 3 } },
  shaky: { label: 'Curl with a shaky picture', yaw: -60, noise: 0.012, plan: plan(THREE), pose: curl, truth: { movement: 'elbow_flexion', side: 'right', start: 10, end: 125, reps: 3 } },
  covered: { label: 'Elbow hidden in the second repetition', yaw: -60, plan: plan(THREE), hidden: (t) => (t > 4.8 && t < 5.8 ? [14] : []), pose: curl, truth: { movement: 'elbow_flexion', side: 'right', start: 10, end: 125, reps: 2, left: 1 } },
  hidden: { label: 'Elbow hidden all the time', yaw: -60, plan: plan(THREE), hidden: () => [14, 16], pose: curl, truth: { none: true } },
  still: { label: 'Standing still', noise: 0.004, plan: plan([], 8), pose: between({}, {}), truth: { none: true } },
  once: { label: 'One curl only', yaw: -60, plan: plan([[1.2, 0, 1.4, 0.8]]), pose: curl, truth: { movement: 'elbow_flexion', side: 'right', start: 10, end: 125, reps: 1 } },
  mirror: { label: 'Right arm curl in a mirror picture', yaw: -60, mirrored: true, plan: plan(THREE), pose: curl, truth: { movement: 'elbow_flexion', side: 'left', start: 10, end: 125, reps: 3 } },
  jack: { label: 'Jumping jacks: both arms and both legs', plan: plan(FAST), noise: 0.004, pose: between({}, { rShoulderAbd: 155, lShoulderAbd: 155, rHipAbd: 26, lHipAbd: 26 }), truth: { movement: 'shoulder_elevation', side: 'both', reps: 6, within: 9 } },
  curls: { label: 'Both arms curl together', yaw: 20, plan: plan(THREE), pose: between({}, { rElbow: 125, lElbow: 125 }), truth: { movement: 'elbow_flexion', side: 'both', reps: 3 } },
  press: { label: 'Curl and press: two joints, one after the other', plan: plan([[2.2, 0, 2.2, 0.5], [2.2, 0, 2.2, 0.5], [2.2, 0, 2.2, 0.8]]), pose: (u) => (u < 0.5 ? up(u * 2) : press(u * 2 - 1)), truth: { movement: 'shoulder_elevation', side: 'both', reps: 3 } },
  march: { label: 'Marching: right and left in turns', yaw: 40, plan: TURNS, pose: inTurns(TURNS, { rHip: 70, rKnee: 75 }), truth: { movement: 'knee_flexion', side: 'right', reps: 3 } },
  reach: { label: 'Right arm up with the left leg back', yaw: 50, plan: plan(THREE), pose: between({}, { rShoulder: 130, lHip: -32 }), truth: { movement: 'shoulder_elevation', side: 'right', reps: 3 } },
  lean: { label: 'Curl while leaning back, other arm waving', yaw: -60, plan: plan(THREE), pose: (u, t) => ({ ...curl(u), trunk: -13 * u, lShoulder: 45 * Math.max(0, Math.sin(t * 1.1)) ** 2 }), truth: { movement: 'elbow_flexion', side: 'right', start: 10, end: 125, reps: 3 } },
}
export const FPS = 30
export function sampleAt(name, k) { // the reading at picture k, or null when the sample is over
  const s = SAMPLES[name], t = k / FPS; if (t > s.plan.length) return null
  return reading(s.pose(s.plan.share(t), t), { t: Math.round(t * 1000), yaw: s.yaw, noise: s.noise, seed: k + 1, hidden: s.hidden?.(t) ?? [], mirrored: s.mirrored })
}
export const sample = (name) => { const out = []; for (let k = 0, f; (f = sampleAt(name, k)); k++) out.push(f); return out }
