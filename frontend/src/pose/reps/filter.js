// =============================================================================
// filter.js — cleans the measured angle for COUNTING. Uses real time (milliseconds),
// never "number of pictures", so 10 and 60 pictures a second behave alike.
// The smooth picture on screen (pose/smoothing.js) is a separate path: nothing that is
// drawn, predicted or interpolated ever comes in here.
//   1. one impossible reading is set aside until the next one agrees with it
//   2. One Euro filter: calm when still, quick when moving
//   3. speed = the slope of the last 160 ms, not the difference of two pictures
// =============================================================================

const alpha = (cutoff, dt) => { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1) }

// maxRate (degrees a second) and slack (degrees): the largest believable change between two readings
export function makeAngleFilter({ minCutoff = 1.2, beta = 0.03, maxRate = 1200, slack = 15 } = {}) {
  let last = null // { t, raw, a, d }
  let doubt = null // an unbelievable reading that waits for a second one
  let recent = [] // [t, a] of the last 160 ms
  const reset = () => { last = null; doubt = null; recent = [] }
  const believable = (from, t, raw) => Math.abs(raw - from.raw) <= slack + (maxRate * Math.min(250, t - from.t)) / 1000

  function step(t, raw) {
    if (last && t - last.t > 500) reset() // too long ago to say anything about now
    if (last && !believable(last, t, raw) && !(doubt && believable(doubt, t, raw))) {
      doubt = { t, raw }
      return { spike: true, angle: last.a, velocity: slope(recent) }
    }
    doubt = null
    if (!last) last = { t, raw, a: raw, d: 0 }
    else {
      const dt = Math.max(1, t - last.t) / 1000
      const d = last.d + alpha(1, dt) * ((raw - last.raw) / dt - last.d)
      const a = last.a + alpha(minCutoff + beta * Math.abs(d), dt) * (raw - last.a)
      last = { t, raw, a, d }
    }
    recent.push([t, last.a])
    while (recent.length > 2 && t - recent[0][0] > 160) recent.shift()
    return { spike: false, angle: last.a, velocity: slope(recent) }
  }
  return { step, reset }
}

// Straight line through [ms, degrees] points, in degrees a second
export function slope(points) {
  const n = points.length
  if (n < 2) return 0
  const mt = points.reduce((s, x) => s + x[0], 0) / n, ma = points.reduce((s, x) => s + x[1], 0) / n
  let top = 0, bottom = 0
  for (const [t, a] of points) { top += (t - mt) * (a - ma); bottom += (t - mt) ** 2 }
  return bottom ? (top / bottom) * 1000 : 0
}
