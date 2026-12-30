// =============================================================================
// smoothing.js — makes what is SHOWN calm: the slider, the big number and the drawn
// skeleton. Plain functions, no React.
//
// Nothing here may reach the measuring side. Angles, repetitions, targets, warnings,
// the voice and saved results all use the values of angles.js, never these.
//
//   makeFollower()  the shown angle glides after the newest measured one. A critically
//                   damped spring: it speeds up and slows down softly, does not bounce,
//                   and works by the clock, so it looks the same at 60 or 120 Hz and
//                   whether the model answers 30 or 12 times a second
//   makeNumber()    whole degrees that don't flicker between two neighbours
//   makeSteadier()  body points that tremble less while the person is still
// =============================================================================

// speed: how quickly it follows (per second; it runs about 1.7/speed seconds behind)
// quiet: changes smaller than about this many degrees are followed more slowly
// still: how long the skeleton takes to follow a tremble (ms); wobble: what counts as a
//        tremble, as a share of the picture. A real movement is larger and is followed at once
export const MODES = {
  light: { speed: 45, quiet: 0.8, still: 50, wobble: 0.003 },
  balanced: { speed: 34, quiet: 1.5, still: 90, wobble: 0.004 },
  strong: { speed: 22, quiet: 2.5, still: 160, wobble: 0.006 },
}

const MAX_STEP = 0.05 // s: after a pause of the page, go on gently
const small = (error, size) => Math.exp(-((error / size) ** 2)) // 1 = no difference, 0 = clearly larger

// follow(target, now in ms) -> the angle to show. The first value is shown as it is.
export function makeFollower(mode = MODES.balanced) {
  let x = null, v = 0, last = 0
  return (target, now) => {
    if (x === null) { x = target; last = now; return x }
    const dt = Math.min(MAX_STEP, Math.max(0, (now - last) / 1000))
    last = now
    const off = x - target
    if (v * off > 0) v = 0 // the movement turned round: never drift on away from it
    const w = mode.speed * (1 - 0.6 * small(off, mode.quiet))
    // exact solution of a critically damped spring over dt, so any frame rate gives the same curve
    const k = Math.exp(-w * dt), q = (v + w * off) * dt, left = (off + q) * k
    v = (v - w * q) * k
    const there = left * off <= 0 // arrived: stop there, never past what was measured
    if (there) v = 0
    x = there ? target : target + left
    return x
  }
}

// Whole degrees: changes only when the value is clearly past the half-way point
export function makeNumber(margin = 0.15) {
  let shown = null
  return (value) => {
    if (shown === null || Math.abs(value - shown) > 0.5 + margin) shown = Math.round(value)
    return shown
  }
}

const GAP_MS = 250 // not seen for this long: start again where the body is now
// steady(points, now) -> the same points with calmer x and y. Pass null when nobody is seen.
export function makeSteadier(mode = MODES.balanced) {
  let old = null, last = 0
  return (points, now) => {
    if (!points || !old || old.length !== points.length || now - last > GAP_MS) { old = points; last = now; return points }
    const slow = 1 - Math.exp(-(now - last) / mode.still)
    last = now
    old = points.map((p, i) => {
      const o = old[i]
      const far = Math.hypot(p.x - o.x, p.y - o.y)
      const go = 1 - (1 - slow) * small(far, mode.wobble)
      return { ...p, x: o.x + (p.x - o.x) * go, y: o.y + (p.y - o.y) * go }
    })
    return old
  }
}

// What the screens use. The local tuning panel swaps these to compare; the website never does.
export const display = {
  follower: () => makeFollower(MODES.balanced),
  number: () => makeNumber(),
  steadier: () => makeSteadier(MODES.balanced),
  version: 0, // counts changes, so a running exercise picks them up
}
