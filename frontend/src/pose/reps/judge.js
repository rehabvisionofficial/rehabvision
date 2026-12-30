// =============================================================================
// judge.js — looks at ONE finished attempt and answers, with numbers:
//   was the whole way there and back really seen, was it quick or slow enough to be real,
//   did it go steadily, and did the other joints behave as in this exercise?
// history: [{ t (ms), p (progress, filtered), a (angle, filtered), r (progress as measured), o (other joints), at }]
// Pure functions. Which answers stop a repetition from counting is decided in judge().
// =============================================================================

import { dtw } from './trajectory.js'

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const round = (v, n = 2) => (v == null || !Number.isFinite(v) ? null : Number(v.toFixed(n)))
export const quantile = (list, q) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.round(q * (s.length - 1))] : null }

// Directional efficiency: the direct way divided by the way really gone (1 = no detour).
// Steps smaller than `floor` are camera noise or tremor and are not added up, which also
// makes the result the same at 10 and at 60 pictures a second.
export function efficiency(values, floor) {
  if (values.length < 2) return { value: 1, reversals: 0 }
  let from = values[0], far = values[0], dir = 0, way = 0, reversals = 0
  for (const v of values) {
    if (dir === 0) { if (Math.abs(v - from) >= floor) { dir = Math.sign(v - from); far = v } continue }
    if ((v - far) * dir > 0) far = v
    else if ((far - v) * dir >= floor) { way += Math.abs(far - from); from = far; far = v; dir = -dir; reversals += 1 }
  }
  way += Math.abs(far - from)
  const net = Math.abs(values.at(-1) - values[0])
  return { value: way < floor ? 1 : clamp(net / way), reversals }
}

// Time from 10 % to 90 % of one way, pauses left out, scaled back to the whole way.
// Waiting for a long time and then jerking gives a SHORT time here.
function activeMs(leg, from, to) {
  const share = (h) => (h.p - from) / (to - from || 1)
  let a = 0; leg.forEach((h, i) => { if (share(h) <= 0.1) a = i })
  let b = leg.findIndex((h, i) => i > a && share(h) >= 0.9); if (b < 0) b = leg.length - 1
  let ms = 0
  for (let i = a + 1; i <= b; i++) {
    const dt = leg[i].t - leg[i - 1].t, moved = Math.abs(leg[i].p - leg[i - 1].p) / Math.abs(to - from || 1)
    if (moved / dt > 0.00004) ms += dt // slower than 4 % of the way a second is a pause
  }
  return ms / 0.8
}

// Measured speed over about a tenth of a second, and how much of the way went faster than `limit`
function speeds(history, range, limit) {
  let way = 0, fast = 0, peak = 0
  for (let i = 1, j = 0; i < history.length; i++) {
    while (j < i - 1 && history[i].t - history[j + 1].t >= 90) j++
    const dt = history[i].t - history[j].t; if (!dt) continue
    const v = (Math.abs(history[i].r - history[j].r) * range * 1000) / dt, step = Math.abs(history[i].p - history[i - 1].p)
    way += step; if (v > limit) fast += step
    if (history[i].t - history[j].t >= 60) peak = Math.max(peak, v)
  }
  return { fastShare: way ? fast / way : 0, peak }
}

// How many of the four quarters between the start zone and the furthest point were really measured on this leg
const quarters = (leg, lo, hi) => new Set(leg.map((h) => (h.r - lo) / (hi - lo)).filter((u) => u > 0 && u < 0.97).map((u) => Math.min(3, Math.floor(u * 4)))).size

// Down again to the middle of the way and up once more, without having been back at the start.
// Trembling or shifting around the target is not that: the low point must be under `middle`, and the way at least `size`.
function pumps(history, middle, size) {
  let n = 0, high = 0, low = null
  for (const { p } of history) {
    if (low == null) { high = Math.max(high, p); if (high - p >= size && p < middle) low = p }
    else { low = Math.min(low, p); if (p - low >= size) { n += 1; high = p; low = null } }
  }
  return n
}

function otherJoints(history, rules, resting, reached) {
  return Object.entries(rules).map(([joint, rule]) => {
    const v = history.map((h) => h.o?.[joint]).filter((x) => x != null)
    if (v.length < 5 || v.length < history.length * 0.6) return { joint, observable: false }
    const rest = resting?.[joint] ?? v[0]
    const change = quantile(v.map((x) => Math.abs(x - rest)), 0.92)
    const verdict = rule.no && change > rule.no ? 'other' : rule.need && change < rule.need * Math.min(1, reached) ? 'still' : rule.note && change > rule.note ? 'much' : 'ok'
    return { joint, observable: true, change: round(change, 0), verdict }
  })
}

// Everything that was measured about the attempt
export function measure(attempt, c, profile) {
  const { history } = attempt
  let k = 0; history.forEach((h, i) => { if (h.p > history[k].p) k = i })
  const out = history.slice(0, k + 1), back = history.slice(k), first = history[0], top = history[k], end = history.at(-1)
  // Smaller to-and-fro than this is tremor, or the wavering of the camera that was seen at rest
  const floor = Math.min(0.4, Math.max(c.tremor / c.range, 6 * (attempt.rest?.noise ?? 0))), goal = c.zone + 0.02
  const flat = (h) => Math.min(h.p, c.reach) // moving about inside the target area is not a detour
  const e1 = efficiency(out.map(flat), floor), e2 = efficiency(back.map(flat), floor)
  const oneWay = c.mode === 'oneWay', { fastShare, peak } = speeds(history, c.range, c.maxSpeed)
  const places = history.map((h) => h.at).filter(Boolean)
  const shift = places.length > 4 ? quantile(places.map((p) => Math.abs(p.x - places[0].x)), 0.95) : null
  const outMs = activeMs(out, first.p, top.p), backMs = oneWay ? null : activeMs(back, top.p, end.p)
  return {
    peakAngle: Math.round(top.a), peakProgress: top.p, travel: round(top.p - (attempt.rest?.p ?? first.p)), reachedTarget: top.p >= c.reach, peakAt: top.t,
    totalMs: end.t - first.t, outMs: Math.round(outMs), backMs: backMs == null ? null : Math.round(backMs), holdMs: Math.round(attempt.held),
    peakSpeed: Math.round(peak), averageSpeed: Math.round(((top.p - first.p) * c.range * 1000) / Math.max(1, outMs)), fastShare: round(fastShare),
    efficiencyOut: round(e1.value), efficiencyBack: oneWay ? null : round(e2.value), reversals: e1.reversals + (oneWay ? 0 : e2.reversals), pumps: pumps(history, c.reach - 0.2, Math.max(0.25, 2 * floor, 10 / c.range)),
    quartersOut: quarters(out, goal, top.p), quartersBack: oneWay ? null : quarters(back, goal, top.p),
    gaps: attempt.gaps, hiddenMs: Math.round(attempt.hiddenMs), hiddenWay: round(attempt.hiddenWay), pictures: history.length,
    others: otherJoints(history, c.compensation === 'ignore' ? Object.fromEntries(Object.entries(c.others).filter(([, r]) => r.part)) : c.others, attempt.rest?.o, top.p), shift: round(shift),
    similarity: profile?.path ? dtw(history, profile.path) : null,
  }
}

// kind: valid | deviations | partial | interrupted | unrelated | unverified | artifact.
// reason: the ONE thing that decided it. notes: deviations that did not stop it.
export function judge(m, c, attempt) {
  const no = (kind, reason, detail) => ({ counted: false, kind, reason, detail, notes: [] })
  const oneWay = c.mode === 'oneWay'
  // 1. Is there enough evidence? Half-seen movements are "not verified", never "wrong"
  if (m.hiddenWay > c.maxHidden) return no('unverified', 'hiddenWay')
  if (m.peakProgress < c.minRom || m.travel < c.minRom * 0.8) return no('partial', 'smallRange')
  const few = m.pictures < 8 || m.totalMs / m.pictures > 65 ? 2 : 3 // a slow camera catches fewer places on the way
  if (oneWay ? m.quartersOut < few - 1 : Math.min(m.quartersOut, m.quartersBack) < 1 || m.quartersOut + m.quartersBack < few) return m.gaps ? no('unverified', 'hiddenWay') : no('artifact', 'noPath')
  // 2. Could a body have done this as an exercise?
  if (m.fastShare > 0.5 || m.outMs < c.minLegMs || (!oneWay && (m.backMs < c.minLegMs || m.totalMs < c.minRepMs))) return no('unrelated', 'tooFast')
  // 3. Is it this exercise?
  for (const x of m.others) if (x.observable && (x.verdict === 'other' || x.verdict === 'still')) return no('unrelated', x.verdict === 'other' ? 'otherMovement' : 'notTogether', x.joint)
  if (m.shift > c.shift) return no('unrelated', 'walked')
  const crooked = Math.min(m.efficiencyOut, m.efficiencyBack ?? 1) < c.minEfficiency
  const allowed = c.maxReversals + m.totalMs / 4000 // a slow repetition has more time to waver
  const wandering = Math.min(m.efficiencyOut, m.efficiencyBack ?? 1) < c.minEfficiency + 0.2 && m.reversals > allowed + 1
  if ((crooked && m.reversals > allowed) || wandering ) return no('unrelated', 'backAndForth')
  if (!oneWay && m.pumps > c.maxPumps) return no('unrelated', 'notFullyBack')
  if (c.over && (m.peakProgress - 1) * c.range > c.over) return no('unrelated', 'tooFar')
  // 4. Did it do what this plan asks for?
  if (c.stages && attempt.stage < c.stages.length) return no('partial', 'stages')
  if (c.holdMs && m.holdMs < c.holdMs) return no('partial', 'holdShort')

  const notes = []
  for (const x of m.others) if (x.verdict === 'much') notes.push({ note: 'compensation', joint: x.joint })
  if (!m.reachedTarget) notes.push({ note: 'belowTarget' })
  if (m.gaps) notes.push({ note: 'briefGap' })
  if (crooked) notes.push({ note: 'unsteady' })
  if (m.peakSpeed > c.maxSpeed * 0.8) notes.push({ note: 'quick' })
  const moved = notes.find((n) => n.note === 'compensation')
  if (moved && c.compensation === 'reject') return { ...no('deviations', 'compensation', moved.joint), notes }
  if (notes.length && !c.countDeviations) return { ...no('deviations', notes[0].note, notes[0].joint), notes }
  return { counted: true, kind: notes.length ? 'deviations' : 'valid', reason: null, notes }
}

// EXPERIMENTAL and for the developer view only: an engineering summary, not a clinical score.
// Parts that could not be observed are left out and the others weigh more; `confidence` says
// how much was seen. It never decides whether a repetition counts.
export const WEIGHTS = { range: 25, path: 20, steady: 15, timing: 15, posture: 15, smooth: 10 }
export function quality(m, c, profile, confidence, weights = WEIGHTS) {
  const seen = m.others.filter((x) => x.observable && c.others[x.joint].note)
  const near = (ms, usual) => (usual ? clamp(1.25 - Math.abs(Math.log2(ms / usual)) / 2) : null) // half or double the time is still 0.75
  const parts = {
    range: clamp(m.peakProgress),
    path: m.similarity == null ? null : clamp(1 - m.similarity / 0.12),
    steady: clamp((Math.min(m.efficiencyOut, m.efficiencyBack ?? 1) - 0.4) / 0.5),
    timing: profile?.going ? near(m.outMs, profile.going) : clamp((m.outMs - c.minLegMs) / 600),
    posture: seen.length ? Math.min(...seen.map((x) => clamp(1.5 - x.change / (2 * c.others[x.joint].note)))) : null,
    smooth: clamp(1 - m.reversals / 5),
  }
  const used = Object.entries(parts).filter(([, v]) => v != null), total = used.reduce((s, [k]) => s + weights[k], 0)
  return { score: Math.round((100 * used.reduce((s, [k, v]) => s + weights[k] * v, 0)) / total), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, round(v)])), confidence: round(confidence * (total / Object.values(weights).reduce((a, b) => a + b, 0))) }
}
