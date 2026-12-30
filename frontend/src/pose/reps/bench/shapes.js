// =============================================================================
// shapes.js — is "dynamic time warping" (DTW) worth it? MADE-UP movements.
//   node src/pose/reps/bench/shapes.js
// Both ways compare each repetition with one recorded repetition. The question: how well does
// the number tell good repetitions (other speeds, sizes, tremor, a pause) from wrongly shaped ones?
// AUC: 0.5 = like tossing a coin, 1 = always tells them apart.
// =============================================================================
import { dice } from './scenes.js'
import { dtw, similarity, toPath } from '../trajectory.js'

const soft = (u) => 0.5 - 0.5 * Math.cos(Math.PI * u), d = dice(77), b = d.between
// out, hold, back in seconds; bend: changes the rhythm; pause at half of the way; bounce: to and fro
function rep({ out, hold = 0, back, size = 1, bend = 1, shake = 0, pause = 0, bounce = 0 }) {
  const list = [], total = out + pause + hold + back
  for (let t = 0; t <= total; t += 1 / 30) {
    let p = 1
    if (t < out + pause) { const x = t < out / 2 ? t : t < out / 2 + pause ? out / 2 : t - pause; p = soft((x / out) ** bend) }
    if (t > out + pause + hold) p = 1 - soft(Math.min(1, (t - out - pause - hold) / back) ** (1 / bend))
    p += bounce * Math.sin((6 * Math.PI * t) / total) * soft(Math.min(1, (4 * Math.min(t, total - t)) / total))
    list.push({ t: t * 1000, p: size * p + shake * Math.sin(31 * t) + 0.012 * d.normal() })
  }
  return list
}
const path = toPath(rep({ out: 1.3, back: 1.4 })), many = (n, f) => Array.from({ length: n }, f)
const good = {
  'other speed and size': () => rep({ out: b(0.8, 3), back: b(0.8, 3), size: b(0.6, 1) }), tremor: () => rep({ out: 2, back: 2.2, shake: 0.04 }),
  'a pause on the way': () => rep({ out: 1.4, back: 1.5, pause: b(0.4, 1.5) }), 'uneven rhythm': () => rep({ out: 1.5, back: 1.5, bend: b(0.75, 1.35) }),
}
const bad = {
  'to and fro on the way': () => rep({ out: 1.5, back: 1.5, bounce: b(0.25, 0.4) }), 'waits, then a jerk': () => rep({ out: 1.8, back: 1.8, bend: b(4, 7) }),
  'stays up, short ways': () => rep({ out: 0.4, hold: b(2, 4), back: 0.4 }),
}
const G = Object.values(good).flatMap((f) => many(100, f)), W = Object.values(bad).flatMap((f) => many(100, f)) // the same repetitions for both
const auc = (fn) => { const g = G.map((r) => fn(r, path)), w = W.map((r) => fn(r, path)); let s = 0; for (const x of g) for (const y of w) s += x < y ? 1 : x === y ? 0.5 : 0; return (s / (g.length * w.length)).toFixed(3) }
const speed = (fn) => { const r = rep({ out: 2, back: 2 }); for (let i = 0; i < 2000; i++) fn(r, path); const t0 = performance.now(); for (let i = 0; i < 5000; i++) fn(r, path); return ((performance.now() - t0) / 5000).toFixed(4) }
const mean = (list, fn) => (list.reduce((s, r) => s + fn(r, path), 0) / list.length).toFixed(3)

console.log('MADE-UP repetitions. Average difference from the recording:')
const lines = {}
Object.keys(good).forEach((k, i) => { const l = G.slice(i * 100, i * 100 + 100); lines[`good: ${k}`] = { simple: mean(l, similarity), DTW: mean(l, dtw) } })
Object.keys(bad).forEach((k, i) => { const l = W.slice(i * 100, i * 100 + 100); lines[`wrong: ${k}`] = { simple: mean(l, similarity), DTW: mean(l, dtw) } })
console.table(lines)
console.table({ 'tells good from wrong (AUC)': { simple: auc(similarity), DTW: auc(dtw) }, 'ms for one repetition': { simple: speed(similarity), DTW: speed(dtw) } })
