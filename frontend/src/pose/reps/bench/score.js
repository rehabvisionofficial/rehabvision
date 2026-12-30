// =============================================================================
// score.js — plays the same pictures to the old and the new counter and compares what they
// counted with what really happened. One counted repetition can explain only one real one.
// =============================================================================

import { landmarksFor, makeRepCounter, makeSmoother, measureAngle, visibleEnough } from '../../angles.js'
import { makeTracker } from '../tracker.js'

// The counter as it was: exactly the steps ExerciseCoach.jsx did for every picture
export function oldCounter(plan) {
  const smooth = makeSmoother(0.3), count = makeRepCounter({ start: plan.startAngle, target: plan.targetAngle }), ids = landmarksFor(plan.exerciseId, plan.side)
  return (f) => {
    if (!f.image || !f.world || !visibleEnough(f.image, ids)) return null
    const a = smooth(measureAngle(plan.exerciseId, plan.side, f.world, { points: f.image, width: f.width, height: f.height }))
    return a == null ? null : count(a).completed
  }
}
export function play(frames, plan, which, options) {
  const counts = [], attempts = []
  const tracker = which === 'old' ? null : makeTracker(plan, options), old = which === 'old' ? oldCounter(plan) : null
  let result = null; const begun = performance.now()
  for (const f of frames) {
    if (old) { const c = old(f); if (c) counts.push({ t: f.t / 1000, ...c }) } else {
      result = tracker.frame(f)
      if (result.completed) counts.push({ t: f.t / 1000, ...result.completed })
      if (result.attempt) attempts.push(result.attempt)
    }
  }
  return { counts, attempts, last: result, ms: (performance.now() - begun) / Math.max(1, frames.length) }
}

// A count belongs to a real repetition if it comes between its middle and 1.2 s after its end
export function match(real, counts) {
  const free = new Set(counts), pairs = []
  for (const r of real) {
    const near = [...free].filter((c) => c.t >= (r.from + r.to) / 2 && c.t <= r.to + 1.2).sort((a, b) => Math.abs(a.t - r.to) - Math.abs(b.t - r.to))[0]
    if (near) { free.delete(near); pairs.push({ real: r, count: near, late: near.t - r.to }) }
  }
  const twice = [...free].filter((c) => real.some((r) => c.t >= r.from && c.t <= r.to + 0.3)).length
  return { tp: pairs.length, fn: real.length - pairs.length, fp: free.size - twice, twice, off: Math.abs(counts.length - real.length), late: pairs.map((p) => p.late) }
}
export function total(list) {
  const sum = (k) => list.reduce((s, x) => s + x[k], 0), tp = sum('tp'), fn = sum('fn'), wrong = sum('fp') + sum('twice'), late = list.flatMap((x) => x.late).sort((a, b) => a - b)
  const precision = tp + wrong ? tp / (tp + wrong) : null, recall = tp + fn ? tp / (tp + fn) : null
  return { real: tp + fn, right: tp, missed: fn, wrong: sum('fp'), twice: sum('twice'), precision, recall, f1: precision && recall ? (2 * precision * recall) / (precision + recall) : null, offPerClip: sum('off') / list.length, lateMs: late.length ? Math.round(late[Math.floor(late.length / 2)] * 1000) : null }
}
