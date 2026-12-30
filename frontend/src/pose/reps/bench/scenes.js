// =============================================================================
// scenes.js — MADE-UP movements with a known answer, for comparing counters. No person, no
// recording: the app's 3D body is posed at every moment and its joints are "read" as a camera
// would (demonstrate/samples.js), with camera noise, uneven timing and dropped pictures.
// Every real repetition is written down with its start and end. Good results here show that
// the logic works; they say nothing about accuracy with real people.
// =============================================================================

import { reading } from '../../../demonstrate/samples.js'

const ZOOM = 480 / 2.25 // pixels for a metre in reading()

export function dice(seed) { // the same "random" numbers for the same seed
  let s = (seed * 2654435761) >>> 0 || 1
  const next = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }
  for (let i = 0; i < 8; i++) next()
  return { next, between: (a, b) => a + (b - a) * next(), normal: () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(2 * Math.PI * next()) }
}

const ARMS = { rShoulderAbd: 10, lShoulderAbd: 10, rElbow: 10, lElbow: 10, rHipAbd: 5, lHipAbd: 5 }
const SIT = { ...ARMS, rHip: 85, lHip: 85, rKnee: 88, lKnee: 88, rElbow: 40, lElbow: 40 }
const STAND_UP = { rHip: 5, lHip: 5, rKnee: 5, lKnee: 5, rElbow: 10, lElbow: 10 }
// rest -> full: the pose at the start and at the prescribed target
export const EXERCISES = {
  curl: { plan: { exerciseId: 'standing_bicep_curl', side: 'right', startAngle: 10, targetAngle: 120 }, yaw: -60, rest: ARMS, full: { rElbow: 122 } },
  kneeExtension: { plan: { exerciseId: 'seated_knee_extension', side: 'right', startAngle: 90, targetAngle: 15 }, yaw: -60, rest: SIT, full: { rKnee: 13 } },
  armRaise: { plan: { exerciseId: 'standing_shoulder_abduction', side: 'right', startAngle: 10, targetAngle: 90 }, yaw: 0, rest: ARMS, full: { rShoulderAbd: 92 } },
  squat: { plan: { exerciseId: 'mini_squat', side: 'right', startAngle: 0, targetAngle: 50 }, yaw: -45, rest: ARMS, full: { rHip: 45, lHip: 45, rKnee: 52, lKnee: 52, trunk: 15, rAnkle: 18, lAnkle: 18 } },
  legOut: { plan: { exerciseId: 'standing_hip_abduction', side: 'right', startAngle: 5, targetAngle: 30 }, yaw: 0, rest: ARMS, full: { rHipAbd: 32 } },
  shortArc: { plan: { exerciseId: 'short_arc_quad', side: 'right', startAngle: 30, targetAngle: 5 }, yaw: -60, rest: { ...ARMS, rHip: 30, lHip: 30, rKnee: 32, lKnee: 32 }, full: { rKnee: 4 } },
}

const soft = (u) => 0.5 - 0.5 * Math.cos(Math.PI * u)
const mix = (a, b, u) => { const out = { ...a }; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * u; return out }

// A story: poses joined in time. go() moves to a pose, rep() is one annotated repetition
export function story(name, seed) {
  const base = EXERCISES[name], ex = { ...base, rest: { ...Object.fromEntries([...Object.keys(base.full), 'trunk', 'rShoulder', 'lShoulder', 'rHip', 'lHip', 'rKnee', 'lKnee'].map((k) => [k, 0])), ...base.rest } } // every joint has a place to come back to
  const d = dice(seed), parts = [], reps = [], faults = []
  let t = 0, here = ex.rest
  const full = { ...ex.rest, ...ex.full }, part = (size) => mix(ex.rest, full, size)
  const s = {
    d, ex, name, reps, faults, parts, now: () => t,
    wait(sec) { const p = here; parts.push({ from: t, to: t + sec, pose: () => p }); t += sec; return s },
    go(to, sec, { shake = null, shape = soft } = {}) {
      const a = here, b = { ...here, ...to }, from = t
      parts.push({ from, to: t + sec, pose: (x) => { const u = shape(Math.min(1, (x - from) / sec)); return mix(a, b, u + (shake ? Math.sin(2 * Math.PI * shake.hz * x) * shake.size * Math.sin(Math.PI * Math.min(1, (x - from) / sec)) : 0)) } })
      t += sec; here = b; return s
    },
    to(size, sec, o) { return s.go(part(size), sec, o) },
    rep({ out = 1.3, hold = 0, back = 1.4, size = 1, rest = 0.6, shake, extra = {}, counts = true, label = 'normal' } = {}) {
      const from = t
      s.go({ ...part(size), ...extra }, out, { shake }); if (hold) s.wait(hold); s.go(ex.rest, back, { shake })
      if (counts) reps.push({ from, to: t, size, label })
      if (rest) s.wait(rest)
      return s
    },
    // Aimless movement of the joints that matter here: size = how far, pace = seconds per change
    fidget(sec, joints, pace = [0.3, 0.9]) {
      const end = t + sec
      while (t < end) { const to = {}; for (const [k, [lo, hi]] of Object.entries(joints)) to[k] = d.between(lo, hi); s.go(to, d.between(...pace)); if (d.next() < 0.3) s.wait(d.between(0.1, 0.8)) }
      return s
    },
    home(sec = 0.8) { return s.go(ex.rest, sec) },
    fault(from, to, what) { faults.push({ from, to, ...what }); return s },
  }
  return s
}

// ---------- the pictures ----------
// fps with uneven intervals and lost pictures; noise in metres, part of it slow drift like a real model
export function film(s, { fps = 30, noise = 0.006, seed = 1, uneven = 0.25, drop = 0.04 } = {}) {
  const d = dice(seed * 977 + Math.round(fps)), out = [], length = s.now(), drift = Array.from({ length: 33 }, () => [0, 0, 0])
  let k = 0
  for (let t = 0; t < length;) {
    const dt = (1 / fps) * (1 + uneven * (2 * d.next() - 1)); t += dt
    if (d.next() < drop) continue
    const part = s.parts.find((p) => t >= p.from && t < p.to) ?? s.parts.at(-1), on = s.faults.filter((f) => t >= f.from && t < f.to)
    if (on.some((f) => f.frozen)) continue // the camera stands still: no new picture arrives
    const ms = Math.round(t * 1000 * 10) / 10
    if (on.some((f) => f.nobody)) { out.push({ t: ms, image: null, world: null, width: 640, height: 480 }); continue }
    let f = reading(part.pose(t), { t: ms, yaw: (s.yaw?.(t) ?? 0) + s.ex.yaw, hidden: on.flatMap((x) => x.hidden ?? []), seed: ++k })
    const keep = Math.exp(-dt / 0.15)
    f = { ...f, world: f.world.map((p) => ({ ...p })), image: f.image.map((p) => ({ ...p })) }
    for (let i = 0; i < 33; i++) {
      const g = drift[i]; for (let a = 0; a < 3; a++) g[a] = keep * g[a] + Math.sqrt(1 - keep * keep) * noise * 0.8 * d.normal()
      const n = [0, 1, 2].map((a) => g[a] + 0.6 * noise * d.normal())
      f.world[i].x += n[0]; f.world[i].y += n[1]; f.world[i].z += n[2] * 1.8
      f.image[i].x += (n[0] * ZOOM) / 640; f.image[i].y += (n[1] * ZOOM) / 480
    }
    const walk = s.walk?.(t) ?? 0; if (walk) for (const p of f.image) p.x += walk
    for (const x of on) if (x.change) f = x.change(f, t)
    if (on.some((x) => x.spike)) { const i = [13, 14, 15, 16, 25, 26, 27, 28]; for (const j of i) { f.world[j].x += d.normal() * 0.35; f.world[j].y += d.normal() * 0.35; f.world[j].z += d.normal() * 0.35; f.image[j].x += d.normal() * 0.12; f.image[j].y += d.normal() * 0.16 } }
    out.push(f)
  }
  return out
}

// ---------- faults of the tracking ----------
const SIDES = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], ...Array.from({ length: 11 }, (_, i) => [11 + 2 * i, 12 + 2 * i])]
export const swapLeftRight = (f) => { const turn = (list) => { const o = [...list]; for (const [a, b] of SIDES) [o[a], o[b]] = [o[b], o[a]]; return o }; return { ...f, image: turn(f.image), world: turn(f.world) } }
export const otherPerson = (pose, yaw) => (f, t) => { const g = reading(pose(t), { t: f.t, yaw, seed: Math.round(f.t) }); return { ...g, image: g.image.map((p) => ({ ...p, x: 0.82 + (p.x - 0.5) * 0.6, y: 0.4 + (p.y - 0.4) * 0.6 })) } }
export const CHAIN = { curl: [12, 14, 16], kneeExtension: [24, 26, 28], armRaise: [24, 12, 14], squat: [24, 26, 28], legOut: [12, 24, 26, 23], shortArc: [24, 26, 28] }

// ---------- what people do besides the exercise ----------
const HANDS = { rElbow: [15, 105], rShoulder: [-5, 45], rShoulderAbd: [5, 35], lElbow: [15, 105], lShoulder: [-5, 45], trunk: [-4, 8] }
export const OTHER = {
  still: { label: 'standing or sitting still', run: (s) => s.wait(20) },
  talking: { label: 'talking with the hands', run: (s) => s.fidget(20, HANDS).home() },
  scratch: { label: 'scratching the head', run: (s) => { for (let i = 0; i < 3; i++) { const up = { rShoulder: s.d.between(75, 100), rShoulderAbd: 25, rElbow: s.d.between(120, 138) }; s.go(up, s.d.between(0.6, 1)); for (let j = 0; j < 4; j++) s.go({ rElbow: s.d.between(112, 138) }, 0.18); s.home(s.d.between(0.6, 1)).wait(s.d.between(0.5, 2)) } } },
  clothes: { label: 'adjusting clothes', run: (s) => { for (let i = 0; i < 3; i++) s.fidget(4, { rElbow: [60, 110], lElbow: [60, 110], rShoulder: [-10, 25], rShoulderAbd: [5, 40], trunk: [0, 15] }, [0.2, 0.6]).home().wait(1) } },
  drink: { label: 'drinking from a glass', run: (s) => { for (let i = 0; i < 2; i++) s.go({ rElbow: 80, rShoulder: 20 }, 0.9).wait(0.6).go({ rElbow: 128, rShoulder: 48 }, 0.9).wait(2.5).home(1.2).wait(1.5) } },
  getUp: { label: 'standing up and sitting down, or sitting down and standing up', run: (s) => { const sits = s.ex.rest.rHip > 60; for (let i = 0; i < 2; i++) s.go(sits ? { ...STAND_UP, trunk: 0 } : { ...SIT, trunk: 12 }, 1.6).wait(sits ? 2.5 : 3).home(sits ? 1.7 : 1.6).wait(1.5) } },
  legs: { label: 'moving the legs about', run: (s) => { const b = s.ex.rest; s.fidget(18, { rKnee: [Math.max(0, (b.rKnee ?? 0) - 35), (b.rKnee ?? 0) + 25], lKnee: [Math.max(0, (b.lKnee ?? 0) - 35), (b.lKnee ?? 0) + 25], rHip: [(b.rHip ?? 0) - 10, (b.rHip ?? 0) + 15], rHipAbd: [0, 18], lHipAbd: [0, 18] }).home() } },
  walk: { label: 'walking through the picture', run: (s) => { const from = s.now(); for (let i = 0; i < 6; i++) s.go({ rHip: 28, rKnee: 15, lHip: -12, lKnee: 45 }, 0.5).go({ rHip: -12, rKnee: 48, lHip: 28, lKnee: 15 }, 0.5); s.home(0.5); const to = s.now(); s.walk = (t) => 0.32 * Math.sin((2 * Math.PI * (Math.min(to, Math.max(from, t)) - from)) / (to - from)) } },
  wave: { label: 'waving', run: (s) => { for (let i = 0; i < 2; i++) { s.go({ rShoulderAbd: 85, rElbow: 95 }, 0.8); for (let j = 0; j < 6; j++) s.go({ rElbow: j % 2 ? 100 : 60 }, 0.3); s.home(0.8).wait(1.5) } } },
  shake: { label: 'shaking the limb quickly', run: (s) => { for (let j = 0; j < 24; j++) s.to(j % 2 ? 0.05 : 0.95, 0.16); s.home(0.5).wait(1) } },
}
// Only what fits the starting position
export const FITS = { curl: ['still', 'talking', 'scratch', 'clothes', 'drink', 'shake', 'walk'], kneeExtension: ['still', 'talking', 'getUp', 'legs', 'shake'], armRaise: ['still', 'talking', 'scratch', 'clothes', 'wave', 'shake', 'walk'], squat: ['still', 'talking', 'getUp', 'walk', 'legs', 'shake'], legOut: ['still', 'talking', 'walk', 'legs', 'shake'], shortArc: ['still', 'talking', 'legs', 'shake'] }

// ---------- how repetitions are done ----------
export const WAYS = {
  normal: { label: 'normal', run: (s) => { for (let i = 0; i < 5; i++) s.rep({ out: s.d.between(1, 1.6), back: s.d.between(1, 1.8), size: s.d.between(0.92, 1.03), rest: s.d.between(0.3, 1) }) } },
  fast: { label: 'fast but controlled', run: (s) => { for (let i = 0; i < 6; i++) s.rep({ out: s.d.between(0.5, 0.65), back: s.d.between(0.5, 0.7), rest: s.d.between(0.15, 0.4) }) } },
  slow: { label: 'very slow', run: (s) => { for (let i = 0; i < 3; i++) s.rep({ out: s.d.between(4, 7), back: s.d.between(4, 7), size: s.d.between(0.88, 1), rest: 1 }) } },
  tremor: { label: 'slow with tremor', run: (s) => { for (let i = 0; i < 4; i++) s.rep({ out: 2.4, back: 2.6, size: 0.95, rest: 0.8, shake: { hz: s.d.between(4, 6), size: 0.05 } }) } },
  pauses: { label: 'with pauses on the way', run: (s) => { for (let i = 0; i < 3; i++) { const from = s.now(); s.to(s.d.between(0.35, 0.6), 1.1).wait(s.d.between(0.8, 2.5)).to(0.97, 1.1).wait(0.4).to(s.d.between(0.4, 0.6), 0.9).wait(s.d.between(0.5, 1.5)).to(0, 1); s.reps.push({ from, to: s.now(), size: 0.97, label: 'pauses' }); s.wait(0.8) } } },
  limited: { label: 'limited range (60 to 75 %)', run: (s) => { for (let i = 0; i < 4; i++) s.rep({ out: 1.6, back: 1.6, size: s.d.between(0.62, 0.75), rest: 0.7 }) } },
  straight: { label: 'ten without a rest', run: (s) => { for (let i = 0; i < 10; i++) s.rep({ out: 1, back: 1, rest: 0.05 }) } },
  tooSmall: { label: 'too small (25 to 35 %)', run: (s) => { for (let i = 0; i < 4; i++) s.rep({ out: 0.9, back: 0.9, size: s.d.between(0.25, 0.35), counts: false }) } },
}
