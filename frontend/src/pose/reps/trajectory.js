// =============================================================================
// trajectory.js — compares the SHAPE of a repetition with a recorded one.
// path = 21 numbers: how far along (0 = start, 1 = furthest) at equal steps of time.
// Size and duration are taken out on purpose: a patient moves less and slower than the
// person who recorded the exercise. Range and time are checked separately (judge.js).
//   similarity(): average distance at the same moment. 0 = same shape
//   dtw():        the same with "dynamic time warping": moments may slide by up to `band`
// bench/shapes.js compares both: DTW forgives a pause or another rhythm and tells wrong shapes apart
// better, for a hundredth of a millisecond per repetition. So DTW is used, once per finished
// repetition, to describe it (developer view). It never decides whether something counts.
// =============================================================================

export const STEPS = 21

// history: [{ t, p }] -> 21 evenly spaced values, straight lines between measured points
export function toPath(history) {
  const t0 = history[0].t, t1 = history.at(-1).t, ps = history.map((h) => h.p), lo = Math.min(ps[0], ps.at(-1)), hi = Math.max(...ps)
  if (t1 <= t0 || hi - lo < 0.05) return null
  const out = []
  for (let i = 0, j = 0; i < STEPS; i++) {
    const t = t0 + ((t1 - t0) * i) / (STEPS - 1)
    while (j < history.length - 2 && history[j + 1].t < t) j++
    const a = history[j], b = history[j + 1], u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0
    out.push(Math.round(((a.p + (b.p - a.p) * u - lo) / (hi - lo)) * 1000) / 1000)
  }
  return out
}

export function similarity(history, path) {
  const mine = toPath(history)
  if (!mine || path?.length !== STEPS) return null
  return Math.round((mine.reduce((s, v, i) => s + Math.abs(v - path[i]), 0) / STEPS) * 1000) / 1000
}

export function dtw(history, path, band = 0.15) {
  const a = toPath(history)
  if (!a || path?.length !== STEPS) return null
  const n = STEPS, w = Math.ceil(band * n)
  let row = Array(n + 1).fill(Infinity); row[0] = 0
  for (let i = 1; i <= n; i++) {
    const next = Array(n + 1).fill(Infinity)
    for (let j = Math.max(1, i - w); j <= Math.min(n, i + w); j++) next[j] = Math.abs(a[i - 1] - path[j - 1]) + Math.min(row[j], next[j - 1], row[j - 1])
    row = next
  }
  return Math.round((row[n] / n) * 1000) / 1000
}
