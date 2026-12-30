// =============================================================================
// analyze.js — EXPERIMENTAL. From a short demonstration to an exercise draft. No React, no camera.
//   frame  = { t (ms), image: [33 points 0..1 with visibility], world: [33 in metres], width, height }
//   result = what moved, the repetitions found, what was left out and why, and an editable movement
// Angles are the app's own (pose/angles.js measureAngle): 0 = neutral, larger = more bend or lift,
// in degrees. They are camera estimates, not clinical measurements.
// Every joint is looked at, and joints that move in the same rhythm are taken as ONE movement (belongs()):
//   line  = there and back in time with the lead joint (arms and legs of a jumping jack)
//   path  = its own order, but the same in every repetition (the elbows in a curl and press)
//   turns = the other side does the same in between (marching)
// It never forces three repetitions, never uses single extreme readings, and asks when unsure.
// =============================================================================

import { MOVEMENTS, measureAngle, registerCustomExercises, visibleEnough } from '../pose/angles.js'
import { FORMAT, START, VERSION, fit } from '../body/motion.js'
import { MAX_FRAMES } from '../pose/mannequin.js'

// full: a large range for this joint, to compare joints fairly. rough: the camera reads it less well
export const TRACKS = {
  elbow_flexion: { name: 'Elbow bend', title: 'Elbow Flexion', part: 'arm', keys: ['Elbow'], full: 130 },
  shoulder_elevation: { name: 'Arm raise', title: 'Shoulder Raise', part: 'arm', keys: ['Shoulder', 'ShoulderAbd'], full: 150 },
  wrist_flexion_extension: { name: 'Wrist bend', title: 'Wrist Bend', part: 'arm', keys: ['Wrist'], full: 70, rough: 0.55 },
  hip_flexion_extension: { name: 'Hip forward or back', title: 'Hip Flexion', part: 'leg', keys: ['Hip'], full: 100 },
  hip_abduction: { name: 'Leg out to the side', title: 'Hip Abduction', part: 'leg', keys: ['HipAbd'], full: 45 },
  knee_flexion: { name: 'Knee bend', title: 'Knee Flexion', part: 'leg', keys: ['Knee'], full: 120 },
  ankle_dorsiflexion: { name: 'Toes up', title: 'Ankle Dorsiflexion', part: 'leg', keys: ['Ankle'], full: 30, rough: 0.6 },
  ankle_plantarflexion: { name: 'Toes down', title: 'Ankle Plantarflexion', part: 'leg', keys: ['Ankle'], full: 45, rough: 0.6 },
}
const id = (m) => `demo:${m}`
registerCustomExercises(Object.keys(TRACKS).map((m) => ({ id: id(m), movement: m })))
export function angleOf(f, m, side) { // one frame, one joint: the app's own angle, or null if it cannot be seen
  const v = visibleEnough(f.image, MOVEMENTS[m].ids[side]) ? measureAngle(id(m), side, f.world, { points: f.image, width: f.width, height: f.height }) : null
  return Number.isFinite(v) ? v : null
}
const GAP = 250 // ms: a shorter loss of sight is bridged, a longer one is left out

// ---------- small tools ----------
const sorted = (a) => [...a].sort((x, y) => x - y)
export const median = (a) => { const s = sorted(a), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null }
const quantile = (a, q) => { const s = sorted(a); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] }
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const sd = (a) => (a.length < 2 ? 0 : Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2))))
const deg = (r) => (r * 180) / Math.PI
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => { const l = Math.hypot(...a); return l > 1e-6 ? a.map((x) => x / l) : null }

// A person filmed in a mirror picture has left and right exchanged: this puts them back
const PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], ...Array.from({ length: 11 }, (_, i) => [11 + 2 * i, 12 + 2 * i])]
export function swapSides(f) {
  const turn = (list, flip) => { const out = list.map((p) => p && flip(p)); for (const [a, b] of PAIRS) [out[a], out[b]] = [out[b], out[a]]; return out }
  return { ...f, image: turn(f.image, (p) => ({ ...p, x: 1 - p.x })), world: turn(f.world, (p) => ({ ...p, x: -p.x })) }
}

// ---------- one frame -> the figure's angles, from the directions of the limbs ----------
export function poseOf(f) {
  const w = (i) => { const p = f.world[i]; return p && (f.image[i]?.visibility ?? 0) >= 0.5 ? [p.x, -p.y, -p.z] : null } // x left, y up, z forward, as in rig.js
  const [ls, rs, lh, rh] = [11, 12, 23, 24].map(w), out = {}
  if (!ls || !rs || !lh || !rh) return out
  const mid = (a, b) => a.map((x, i) => (x + b[i]) / 2), Y = unit(sub(mid(ls, rs), mid(lh, rh)))
  const across = sub(sub(ls, rs), sub(rh, lh)), X = Y && unit(sub(across, Y.map((y) => y * dot(across, Y)))); if (!X) return out
  const Z = cross(X, Y), flat = unit([Z[0], 0, Z[2]]); if (!flat) return out
  out.trunk = deg(Math.atan2(dot(Y, flat), Y[1]))
  for (const [s, sign, sh, el, hip, kn] of [['l', 1, 11, 13, 23, 25], ['r', -1, 12, 14, 24, 26]]) for (const [j, a, b] of [['Shoulder', sh, el], ['Hip', hip, kn]]) {
    const p = w(a), q = w(b), d = p && q && unit(sub(q, p)); if (!d) continue
    out[s + j] = deg(Math.asin(Math.max(-1, Math.min(1, dot(d, Z))))); out[`${s + j}Out`] = deg(Math.asin(Math.max(-1, Math.min(1, sign * dot(d, X))))); out[`${s + j}Abd`] = deg(Math.atan2(sign * dot(d, X), -dot(d, Y)))
  }
  return out
}
// Forward f and sideways a, or 180 - f and a - 180, are the same direction: take the one nearer to the last
function settle(p, key, last) {
  const f = p[key], a = p[`${key}Abd`]; if (f == null || a == null) return last
  if (Math.abs(f) > 76) return { f, a: last?.a ?? 0 } // pointing straight forward: "sideways" has no meaning there
  const was = last ?? { f: 0, a: 0 }, way = [{ f, a }, { f: 180 - f, a: a - 180 }, { f: 180 - f, a: a + 180 }].filter((x) => x.f <= 180 && x.a > -41 && x.a <= 180)
  return way.sort((x, y) => Math.hypot(x.f - was.f, x.a - was.a) - Math.hypot(y.f - was.f, y.a - was.a))[0] ?? { f, a }
}

// ---------- one angle over time ----------
function clean(t, raw) { // bridge flickers, drop single wrong readings, then smooth without delay
  const v = [...raw], n = v.length, gaps = []
  for (let i = 0; i < n; i++) if (v[i] == null) {
    let j = i; while (j < n && v[j] == null) j++
    const from = i ? t[i - 1] : t[0], to = j < n ? t[j] : t[n - 1]
    if (i && j < n && to - from <= GAP) for (let k = i; k < j; k++) v[k] = v[i - 1] + ((v[j] - v[i - 1]) * (t[k] - from)) / (to - from)
    else if (to - from > GAP) gaps.push([from, to])
    i = j
  }
  const m = v.map((x, i) => (x == null ? null : median(v.slice(Math.max(0, i - 2), i + 3).filter((y) => y != null))))
  const s = m.map((x, i) => {
    if (x == null) return null
    let sum = 0, weight = 0
    for (const way of [-1, 1]) for (let k = way > 0 ? i : i - 1; k >= 0 && k < n && m[k] != null && Math.abs(t[k] - t[i]) < 210; k += way) { const g = Math.exp(-0.5 * ((t[k] - t[i]) / 70) ** 2); sum += g * m[k]; weight += g }
    return sum / weight
  })
  return { s, gaps }
}
// Turning points: a change of direction counts once the angle has come back by `least` degrees
function turns(s, least) {
  const out = []; let hi = -1, lo = -1, dir = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] == null) continue
    if (hi < 0) { hi = lo = i; continue }
    if (dir >= 0 && s[i] > s[hi]) hi = i
    if (dir <= 0 && s[i] < s[lo]) lo = i
    if (dir >= 0 && s[hi] - s[i] >= least && (dir || hi > lo || s[hi] - s[i] >= least)) { if (dir || hi !== i) out.push({ i: hi, top: true }); dir = -1; lo = i } else if (dir <= 0 && s[i] - s[lo] >= least) { out.push({ i: lo, top: false }); dir = 1; hi = i }
  }
  if (dir) out.push({ i: dir > 0 ? hi : lo, top: dir > 0 })
  return out
}
export const WHY = { partial: 'smaller than the others', unfinished: 'not finished', unclear: 'the joint was hidden', quick: 'too quick to be sure', large: 'much larger than the others', trimmed: 'outside the part you kept', rejected: 'left out by you' }
function repetitions(t, { s, gaps }, range, limits) {
  const first = s.findIndex((x) => x != null), known = s.filter((x) => x != null), points = turns(s, Math.max(limits, range * 0.25))
  if (points.length < 2) return { reps: [], up: true }
  const begin = median(s.filter((x, i) => x != null && t[i] - t[first] < 500)), up = Math.abs(begin - quantile(known, 0.08)) <= Math.abs(begin - quantile(known, 0.92)) // do they begin at the low or at the high end?
  const reps = []
  points.forEach((b, k) => {
    if (b.top !== up) return
    const a = points[k - 1], c = points[k + 1]
    if (!a) { if (c) reps.push({ from: t[first], peakAt: t[b.i], to: t[c.i], start: null, peak: s[b.i], amp: Math.abs(s[b.i] - s[c.i]), out: 'unfinished' }); return }
    const amp = Math.abs(s[b.i] - s[a.i]), near = Math.max(2.5, amp * 0.08), top = Math.max(2, amp * 0.04), end = c?.i ?? s.length - 1
    let i0 = b.i, i1 = b.i, h0 = b.i, h1 = b.i
    while (i0 > a.i && (s[i0] == null || Math.abs(s[i0] - s[a.i]) > near)) i0--
    while (i1 < end && (s[i1] == null || Math.abs(s[i1] - s[end]) > near)) i1++
    while (h0 > i0 && s[h0 - 1] != null && Math.abs(s[h0 - 1] - s[b.i]) <= top) h0--
    while (h1 < i1 && s[h1 + 1] != null && Math.abs(s[h1 + 1] - s[b.i]) <= top) h1++
    const from = t[i0], to = t[i1], length = to - from, still = t[h1] - t[h0] > length * 0.2 && t[h1] - t[h0] > 350 // a smooth turn is not a pause
    const back = c ? Math.abs(s[b.i] - s[c.i]) : 0
    reps.push({ rest: Math.max(t[a.i], from - 300), from, to, peakAt: t[b.i], start: s[a.i], peak: s[b.i], amp, going: (still ? t[h0] : t[b.i]) - from, hold: still ? t[h1] - t[h0] : 0, back: to - (still ? t[h1] : t[b.i]),
      out: back < amp * 0.6 ? 'unfinished' : gaps.some(([x, y]) => x < to && y > from) ? 'unclear' : length < 500 ? 'quick' : null })
  })
  const amps = sorted(reps.filter((r) => !r.out).map((r) => r.amp)).reverse(), usual = amps.length > 2 ? amps[1] : amps[0], middle = median(amps)
  for (const r of reps) if (!r.out) { if (r.amp < usual * 0.7) r.out = 'partial'; else if (amps.length > 2 && r.amp > middle * 1.35) r.out = 'large' }
  return { reps, up }
}
const together = (a, b) => { // how much two angles move in time: 0..1
  const x = [], y = []; a.forEach((v, i) => { if (v != null && b[i] != null) { x.push(v); y.push(b[i]) } })
  if (x.length < 10) return 0
  const mx = mean(x), my = mean(y), d = Math.sqrt(x.reduce((q, v) => q + (v - mx) ** 2, 0) * y.reduce((q, v) => q + (v - my) ** 2, 0))
  return d < 1e-6 ? 0 : Math.abs(x.reduce((q, v, i) => q + (v - mx) * (y[i] - my), 0) / d)
}

// ---------- several joints, one movement ----------
const STEPS = 24
// One joint around every peak of the lead joint, as 25 values: is it the same story each time? 0..1
function belongs(t, line, peaks, range) {
  if (peaks.length < 2) return 0
  const period = median(peaks.slice(1).map((p, i) => p - peaks[i])), paths = []
  for (const p of peaks) {
    const path = []; let i = 0
    for (let k = 0; k <= STEPS; k++) { const x = p + period * (k / STEPS - 0.5); while (i < t.length - 1 && t[i + 1] <= x) i++; path.push(x < t[0] - 150 || x > t.at(-1) + 150 ? null : line[i]) }
    if (path.filter((v) => v != null).length > STEPS * 0.7) paths.push(path)
  }
  if (paths.length < 2) return 0
  const usual = Array.from({ length: STEPS + 1 }, (_, k) => median(paths.map((p) => p[k]).filter((v) => v != null)))
  const alike = paths.map((p) => { const v = p.filter((y) => y != null); return Math.max(...v) - Math.min(...v) < range * 0.5 ? 0 : together(p, usual) })
  return median(alike) * (alike.filter((v) => v > 0.7).length / alike.length) // it must take part nearly every time
}
// Does the other side do the same, each time between two peaks of this side?
function inTurns(a, b) {
  if (!a.good.length || !b?.good.length || Math.abs(a.good.length - b.good.length) > 1 || Math.min(a.range, b.range) < Math.max(a.range, b.range) * 0.6) return false
  const all = [...a.good.map((r) => [r.peakAt, 'a']), ...b.good.map((r) => [r.peakAt, 'b'])].sort((x, y) => x[0] - y[0])
  return all.length > 2 && all.every((x, i) => !i || x[1] !== all[i - 1][1]) && together(a.line, b.line) < 0.6
}
// A name to start from. The therapist can write another one
function nameOf({ joints, side, alternates, title }) {
  const has = (m) => joints.some((j) => j.movement === m), both = (m) => ['left', 'right'].every((s) => joints.some((j) => j.movement === m && j.side === s))
  if (alternates) return has('hip_flexion_extension') && has('knee_flexion') ? 'Marching' : `Alternating ${title}`
  const squat = both('knee_flexion') && both('hip_flexion_extension'), arms = both('shoulder_elevation')
  if (arms && both('hip_abduction') && !squat) return 'Jumping Jack'
  if (squat) return arms ? 'Squat with Arm Raise' : 'Squat'
  if (arms && both('elbow_flexion')) return joints.some((j) => j.movement === 'elbow_flexion' && j.how === 'path') ? 'Curl and Press' : 'Arm Raise and Bend'
  if (side === 'both') return `Bilateral ${title}`
  const limbs = [...new Set(joints.map((j) => `${j.side === 'left' ? 'Left' : 'Right'} ${TRACKS[j.movement].part === 'arm' ? 'Arm' : 'Leg'}`))]
  return limbs.length > 1 ? limbs.join(' and ') : `${side === 'left' ? 'Left' : 'Right'} ${title}`
}

// ---------- the whole demonstration ----------
// choice: { movement, side } if the therapist says which joint; trim: [from, to] ms; rejected: repetition numbers;
// swap: left and right exchanged; include: { 'l:knee_flexion': true/false } joints added or taken out by hand
export function analyze(all, { choice = null, trim = null, rejected = [], swap = false, include = {} } = {}) {
  const none = (why) => ({ ok: false, why, signals: [], reps: [], questions: [], also: [] })
  const frames = (swap ? all.map(swapSides) : all).filter((f) => !trim || (f.t >= trim[0] && f.t <= trim[1]))
  if (frames.length < 15 || frames.at(-1).t - frames[0].t < 700) return none('The recording is too short.')
  const t = frames.map((f) => f.t), poses = frames.map(poseOf), signals = []
  const reach = (k) => { const v = poses.map((p) => p[k]).filter((x) => x != null); return v.length > 10 ? quantile(v, 0.96) - quantile(v, 0.04) : 0 }
  for (const [m, track] of Object.entries(TRACKS)) for (const side of ['right', 'left']) {
    const raw = frames.map((f) => angleOf(f, m, side))
    const seen = raw.filter((x) => x != null).length / raw.length, line = clean(t, raw), known = line.s.filter((x) => x != null)
    const range = known.length > 10 ? quantile(known, 0.96) - quantile(known, 0.04) : 0, least = track.full < 60 ? 10 : 15
    const r = range >= least && seen > 0.35 ? repetitions(t, line, range, least / 2) : { reps: [], up: true }, good = r.reps.filter((x) => !x.out)
    const even = good.length > 1 ? Math.max(0, 1 - (2 * sd(good.map((x) => x.amp))) / mean(good.map((x) => x.amp))) : 0.6
    // Seen from an angle, a thigh going forward also looks as if it went sideways, and the other way round: ask the 3D direction
    const real = m === 'hip_abduction' ? reach(`${side[0]}HipOut`) > range * 0.5 : m === 'hip_flexion_extension' ? reach(`${side[0]}Hip`) > range * 0.5 : true
    signals.push({ real, id: `${side[0]}:${m}`, movement: m, side, seen, range, line: line.s, gaps: line.gaps, ...r, good,
      score: good.length && real ? (Math.min(3, good.length) / 3) * even * seen * Math.sqrt(Math.min(1, median(good.map((x) => x.amp)) / track.full)) * (track.rough ?? 1) : 0 })
  }
  const ranked = [...signals].sort((a, b) => b.score - a.score)
  // The lead joint: its angles are the ones prescribed later. Among joints that say about the same, prefer the one that goes
  // there and back once in each repetition (an elbow does it twice in a curl and press), then the right side
  let lead = ranked[0]
  const slower = ranked.find((s) => s.good.length >= 2 && s.score > lead.score * 0.6 && Math.abs(s.good.length * 2 - lead.good.length) <= 1 && belongs(t, lead.line, s.good.map((r) => r.peakAt), lead.range) > 0.8)
  if (slower) lead = slower
  if (lead.side === 'left') lead = signals.find((s) => s.movement === lead.movement && s.side === 'right' && s.score > lead.score * 0.9) ?? lead
  const main = choice ? signals.find((s) => s.movement === choice.movement && s.side === choice.side) : lead
  const hidden = signals.filter((s) => s.seen < 0.6 && ['elbow_flexion', 'shoulder_elevation', 'knee_flexion', 'hip_flexion_extension'].includes(s.movement))
  const lost = hidden.length ? `Hard to see: ${hidden.map((s) => `${s.side} ${TRACKS[s.movement].name.toLowerCase()} (${Math.round(s.seen * 100)}% of the time)`).join(', ')}.` : ''
  if (!main?.reps.length) return { ...none(choice && main.seen < 0.6 ? `The camera saw this joint only ${Math.round(main.seen * 100)}% of the time.` : lost ? `No clear movement was found. ${lost}` : 'No clear movement was found: no joint moved far enough and came back.'), signals, t }

  const reps = main.reps.map((r, i) => (rejected.includes(i) && !r.out ? { ...r, out: 'rejected' } : r)), good = reps.filter((r) => !r.out)
  const used = good.length ? good : reps.filter((r) => ['partial', 'unfinished', 'large'].includes(r.out) && r.start != null).slice(0, 1) // a single short motion can still be looked at
  if (!used.length) return { ...none('No repetition is clear enough to use.'), signals, reps, main, t }
  const of = (k) => { const v = used.map((r) => r[k] ?? 0); return { mid: median(v), low: Math.min(...v), high: Math.max(...v), sd: sd(v) } }
  const seen = { start: of('start'), peak: of('peak'), going: of('going'), hold: of('hold'), back: of('back'), amp: of('amp') }

  // what else moved, and whether it moved in time with the main joint
  const track = TRACKS[main.movement], other = main.side === 'right' ? 'left' : 'right'
  const lean = clean(t, poses.map((p) => p.trunk ?? null)), leans = lean.s.filter((x) => x != null), upright = leans.length > 0 && Math.abs(leans[0]) < 60
  const trunk = { id: 'trunk', movement: 'trunk', side: null, line: lean.s, range: leans.length && upright ? quantile(leans, 0.96) - quantile(leans, 0.04) : 0, seen: leans.length / t.length }
  const twin = signals.find((s) => s.movement === main.movement && s.side === other), alternates = include[twin.id] !== false && inTurns(main, twin), peaks = good.map((r) => r.peakAt)
  const also = [...signals, trunk].filter((s) => s !== main && s.real !== false && s.range >= (s.movement === 'trunk' ? 8 : TRACKS[s.movement].rough ? 14 : 12) && s.seen > 0.5)
    .map((s) => ({ s, inTime: together(main.line, s.line) }))
    .filter(({ s }) => !(s.side === main.side && TRACKS[s.movement]?.keys[0] === track.keys[0]))
    // the raised arm changes the hip and side-leg readings only a little: those come from the trunk
    .map(({ s, inTime }) => {
      const pair = s.movement === main.movement && s.side === other, leg = track.part === 'leg' && (s.movement === 'trunk' || TRACKS[s.movement].part === 'leg')
      const both = pair && inTime > 0.8 && s.range > main.range * 0.6, natural = inTime > 0.8 && (both || leg || (TRACKS[s.movement]?.part === track.part && s.side === main.side && !TRACKS[s.movement].rough && s.range > main.range * 0.25))
      // Any limb may belong, if it moves clearly and tells the same story in every repetition
      const rough = s.movement === 'trunk' || TRACKS[s.movement].rough, large = !rough && s.range >= Math.max(12, TRACKS[s.movement].full * 0.25)
      const same = belongs(t, s.line, peaks, s.range), how = inTime > 0.8 ? 'line' : 'path', mine = large && same > 0.8
      const turn = alternates && how === 'path' && s.side === other // moves when it is the other side's turn: shown as the mirror image
      return { id: s.id, movement: s.movement, side: s.side, range: Math.round(s.range), inTime, how, turn, both, on: include[s.id] ?? (natural || mine), name: s.movement === 'trunk' ? 'Trunk lean' : `${s.side === 'left' ? 'Left' : 'Right'} ${TRACKS[s.movement].name.toLowerCase()}` }
    }).sort((a, b) => Number(b.on) - Number(a.on) || b.range - a.range)

  // questions only the therapist can answer
  const sameLimb = (a) => a.how === 'line' && TRACKS[a.movement]?.part === track.part // knee or hip: only the therapist knows which one to prescribe
  const questions = [], rival = ranked.find((s) => s !== main && s.score > main.score * 0.8 && !(s.movement === main.movement && s.side === other) && !also.some((a) => a.id === s.id && a.on && a.side !== null && !sameLimb(a)))
  if (!choice && rival) questions.push({ kind: 'joint', text: 'Two joints moved about equally clearly. Which one is the exercise about?', options: [main, rival].map((s) => ({ movement: s.movement, side: s.side, name: `${s.side === 'left' ? 'Left' : 'Right'} ${TRACKS[s.movement].name.toLowerCase()}` })) })
  for (const a of also) if (!a.on && a.movement === 'trunk' && track.part === 'arm') questions.push({ kind: 'also', id: a.id, text: `The trunk leaned by about ${a.range}° during the arm movement. Is that part of the exercise? It could also be a compensation.` })
    else if (!a.on && a.inTime > 0.6 && a.range >= 15) questions.push({ kind: 'also', id: a.id, text: `${a.name} also changed by about ${a.range}°, partly in time. Is it part of the exercise?` })
  const doubts = []
  if (good.length < 3) doubts.push(good.length ? `Only ${good.length} complete repetition${good.length > 1 ? 's were' : ' was'} found, so how steady the movement is cannot be judged${good.length > 1 ? ' well' : ''}.` : 'There is no complete repetition. This is a partial draft.')
  if (main.seen < 0.85) doubts.push(`The joint was visible ${Math.round(main.seen * 100)}% of the time.`)
  if (good.length > 1 && seen.amp.sd > seen.amp.mid * 0.1) doubts.push(`The repetitions differ in size (${Math.round(seen.amp.low)}° to ${Math.round(seen.amp.high)}°).`)
  if (track.rough) doubts.push('The camera reads this joint only roughly.')
  if (questions.some((q) => q.kind === 'joint')) doubts.push('It is not clear which joint is meant.')
  if (!upright) doubts.push('The person seems to be lying down. The figure is shown upright.')

  // the movement for the 3D body: the middle repetition of every joint that belongs to it
  const joints = [{ movement: main.movement, side: main.side }, ...also.filter((a) => a.on && !a.turn)]
  const moves = new Set(joints.flatMap((j) => (j.movement === 'trunk' ? ['trunk'] : TRACKS[j.movement].keys.map((k) => j.side[0] + k))))
  if (track.keys[0] === 'Shoulder' || joints.some((j) => j.movement === 'shoulder_elevation')) for (const j of joints) if (j.movement === 'shoulder_elevation') moves.add(`${j.side[0]}ShoulderAbd`)
  const lineOf = (m, side) => signals.find((s) => s.movement === m && s.side === side).line
  const at = (time, last) => { // every joint's angle around one moment
    const near = t.flatMap((x, i) => (Math.abs(x - time) <= 70 ? [i] : [])), here = (line) => median(near.map((i) => line[i]).filter((x) => x != null)), p = {}
    for (const s of ['r', 'l']) {
      const side = s === 'r' ? 'right' : 'left', up = here(lineOf('ankle_dorsiflexion', side)), down = here(lineOf('ankle_plantarflexion', side))
      p[`${s}Elbow`] = here(lineOf('elbow_flexion', side)); p[`${s}Knee`] = here(lineOf('knee_flexion', side)); p[`${s}Wrist`] = here(lineOf('wrist_flexion_extension', side)); p[`${s}Ankle`] = up == null ? null : up - down
      for (const j of ['Shoulder', 'Hip']) { const all = near.map((i) => settle(poses[i], s + j, last?.[s + j])).filter(Boolean); if (all.length) { p[s + j] = median(all.map((x) => x.f)); p[`${s + j}Abd`] = median(all.map((x) => x.a)) } }
    }
    p.trunk = upright ? here(lean.s) : 0
    return p
  }
  // A movement with its own order: the middle of all repetitions at 25 moments, then only the positions needed to show it
  function wholeCycle() {
    const mine = [main, ...also.filter((x) => x.on).map((x) => (x.movement === 'trunk' ? trunk : signals.find((s) => s.id === x.id)))].filter((s) => s.range > 0)
    const rest = mine.map((s) => median(s.line.filter((x, i) => x != null && t[i] - t[0] < 500)) ?? s.line.find((x) => x != null))
    const away = t.map((_, i) => mine.reduce((sum, s, k) => sum + (s.line[i] == null ? 0 : Math.abs(s.line[i] - rest[k]) / s.range), 0) / mine.length)
    const tops = peaks.map((p) => t.indexOf(p)), windows = []
    tops.forEach((p, k) => { // from the last quiet moment before the peak to the first one after it
      const lo = k ? tops[k - 1] : 0, hi = tops[k + 1] ?? t.length - 1, before = Math.min(...away.slice(lo, p + 1)) + 0.06, after = Math.min(...away.slice(p, hi + 1)) + 0.06
      let i = p, j = p; while (i > lo && away[i] > before) i--; while (j < hi && away[j] > after) j++
      if (away[i] < 0.25 && away[j] < 0.25) windows.push([t[i], t[j]])
    })
    if (!windows.length) return null
    const lists = windows.map(([x, y]) => { let last = null; return Array.from({ length: STEPS + 1 }, (_, k) => { const p = at(x + ((y - x) * k) / STEPS, last); last = remember(p); return p }) })
    const usual = Array.from({ length: STEPS + 1 }, (_, k) => pose(Object.fromEntries(Object.keys(START).map((key) => { const v = lists.map((l) => l[k][key]).filter((x) => x != null); return [key, v.length ? median(v) : START[key]] }))))
    const chosen = [0, STEPS], length = median(windows.map(([x, y]) => y - x)) / 1000
    while (chosen.length < MAX_FRAMES + 1) { // add the moment that is shown worst so far
      let worst = 0, where = -1
      for (let c = 0; c < chosen.length - 1; c++) for (let k = chosen[c] + 1; k < chosen[c + 1]; k++) {
        const u = 0.5 - 0.5 * Math.cos((Math.PI * (k - chosen[c])) / (chosen[c + 1] - chosen[c]))
        for (const key of moves) { const d = Math.abs(usual[k][key] - (usual[chosen[c]][key] + (usual[chosen[c + 1]][key] - usual[chosen[c]][key]) * u)); if (d > worst) { worst = d; where = k } }
      }
      if (worst < 14) break
      chosen.push(where); chosen.sort((x, y) => x - y)
    }
    if (chosen.length < 3) return null
    const secs = (x, y) => Math.max(0.3, Math.round((10 * length * (y - x)) / STEPS) / 10)
    return { keys: chosen.slice(0, -1).map((k, i) => ({ pose: usual[k], move: i ? secs(chosen[i - 1], k) : 0, hold: 0 })), back: secs(chosen.at(-2), STEPS) }
  }
  const remember = (p) => Object.fromEntries(['rShoulder', 'lShoulder', 'rHip', 'lHip'].map((k) => [k, p[k] == null ? null : { f: p[k], a: p[`${k}Abd`] }]))
  const series = used.map((r) => {
    const half = (r.start + r.peak) / 2; let h = (r.from + r.peakAt) / 2
    for (let i = 0; i < t.length; i++) if (t[i] > r.from && t[i] <= r.peakAt && main.line[i] != null && (main.line[i] - half) * (r.peak - r.start) >= 0) { h = t[i]; break }
    const a = at(Math.min(r.rest, r.from)), b = at(h, remember(a)), c = at(r.peakAt, remember(b)); return [a, b, c]
  })
  const merge = (i) => Object.fromEntries(Object.keys(START).map((k) => { const v = series.map((x) => x[i][k]).filter((x) => x != null); return [k, v.length ? median(v) : START[k]] }))
  const [a, b, c] = [0, 1, 2].map(merge), pose = (p, moved = moves) => Object.fromEntries(Object.keys(START).map((k) => [k, fit(k, moved.has(k) ? p[k] : /Wrist|Ankle/.test(k) ? 0 : a[k])]))
  const from = pose(a), way = pose(b), to = pose(c), time = (ms, low = 0.3) => Math.max(low, Math.round(ms / 100) / 10)
  const bent = [...moves].some((k) => Math.abs(way[k] - (from[k] + to[k]) / 2) > 14) // the joints do not move in step: keep the way there
  const going = seen.going.mid, own = also.some((x) => x.on && !x.turn && x.how === 'path' && x.movement !== 'trunk')
  let back = time(seen.back.mid || going), keys = bent && going > 700
    ? [{ pose: from, move: 0, hold: 0 }, { pose: way, move: time(going / 2), hold: 0 }, { pose: to, move: time(going / 2), hold: time(seen.hold.mid, 0) }]
    : [{ pose: from, move: 0, hold: 0 }, { pose: to, move: time(going), hold: time(seen.hold.mid, 0) }]
  const both = also.some((x) => x.both && x.on)
  if (alternates) { // start, this side, start, the other side
    const r = [...twin.good].sort((x, y) => x.amp - y.amp)[Math.floor(twin.good.length / 2)], over = pose(at(r.peakAt, remember(a)), new Set([...moves].map((k) => (k === 'trunk' ? k : (k[0] === 'r' ? 'l' : 'r') + k.slice(1)))))
    keys = [...keys, { pose: from, move: back, hold: 0 }, { pose: over, move: time(r.going), hold: time(r.hold, 0) }]; back = time(r.back || r.going)
  } else if (own && peaks.length) { const c = wholeCycle(); if (c) { keys = c.keys; back = c.back } }
  // The same movement as numbers, for measuring a patient (shared/motion.js)
  const value = (line, x) => median(t.flatMap((y, i) => (Math.abs(y - x) <= 70 && line[i] != null ? [line[i]] : []))), some = (v) => median(v.filter((y) => y != null))
  const measured = [{ id: main.id, how: 'line' }, ...also.filter((x) => x.on && !x.turn && x.movement !== 'trunk' && !TRACKS[x.movement].rough)].flatMap((j) => {
    const s = signals.find((y) => y.id === j.id), known = s.line.filter((y) => y != null), lo = quantile(known, 0.04), hi = quantile(known, 0.96)
    const start = s === main ? seen.start.mid : some(used.map((r) => value(s.line, Math.min(r.rest, r.from)))), end = s === main ? seen.peak.mid : j.how === 'path' ? (hi - start > start - lo ? hi : lo) : some(used.map((r) => value(s.line, r.peakAt)))
    return start == null || end == null || Math.abs(end - start) < 10 ? [] : [{ movement: s.movement, side: s.side, start: Math.round(start), end: Math.round(end), how: j.how }]
  })
  const side = alternates || both ? 'both' : main.side, name = nameOf({ joints: measured, side, alternates, title: track.title })
  return {
    ok: true, t, signals, main, reps, good: good.length, seen, also, questions, doubts, both, alternates, side, joints: measured, partial: good.length === 0, sure: doubts.length === 0 && good.length >= 3,
    name, up: main.up, angles: { start: Math.round(seen.start.mid), end: Math.round(seen.peak.mid) },
    motion: { format: FORMAT, version: VERSION, name, keys, back },
  }
}
