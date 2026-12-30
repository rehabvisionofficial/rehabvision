// =============================================================================
// run.js — old counter against new, on MADE-UP movements (scenes.js). In the frontend folder:
//   node src/pose/reps/bench/run.js            the check set (seeds 301 to 306, not used for tuning)
//   node src/pose/reps/bench/run.js tune       the set the numbers were chosen with (seeds 1 to 3)
//   add  json=file.json  to save every number
// =============================================================================

import { writeFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { CHAIN, EXERCISES, FITS, OTHER, WAYS, film, otherPerson, story, swapLeftRight } from './scenes.js'
import { match, play, total } from './score.js'

const tune = process.argv.includes('tune'), seeds = tune ? [1, 2, 3] : [301, 302, 303, 304, 305, 306]
const FPS = [10, 15, 24, 30, 60], NOISE = { good: 0.004, usual: 0.008, poor: 0.014 }
let rows = []; const cost = { old: [], new: [] }
const mine = isMainThread ? [] : [workerData] // one exercise in each worker, to use several processor cores
const only = process.argv.find((x) => x.startsWith('only='))?.slice(5)

function test(group, exercise, label, seed, fps, noise, build) {
  if (only && !`${group} ${exercise} ${label}`.includes(only)) return
  const s = story(exercise, seed); s.wait(1); build(s); s.wait(1.4)
  const frames = film(s, { fps, noise: NOISE[noise], seed })
  for (const which of ['old', 'new']) {
    const r = play(frames, s.ex.plan, which); cost[which].push(r.ms)
    rows.push({ group, exercise, label, fps, noise, which, minutes: s.now() / 60, ...match(s.reps, r.counts), unverified: r.attempts.filter((a) => a.kind === 'unverified').length })
    if (only && which === 'new' && !(rows.at(-1).fn + rows.at(-1).fp + rows.at(-1).twice === 0)) console.log(exercise, label, seed, fps, noise, `real ${s.reps.length} counted ${r.counts.length}`, r.attempts.filter((a) => (s.reps.length ? !a.counted : a.counted)).map((a) => `${a.kind}/${a.reason ?? ''}/${a.detail ?? ''} p${a.measures?.peakProgress.toFixed(2)} out${a.measures?.outMs} back${a.measures?.backMs} e${a.measures?.efficiencyOut}/${a.measures?.efficiencyBack} rev${a.measures?.reversals} f${a.measures?.fastShare} q${a.measures?.quartersOut}/${a.measures?.quartersBack} ${a.measures?.others.map((o) => `${o.joint}:${o.change}`).join(',')} sh${a.measures?.shift}`).join('\n   '))
  }
}

for (const seed of seeds) for (const exercise of mine) {
  FPS.forEach((fps) => { for (const [way, w] of Object.entries(WAYS)) test('repetitions', exercise, way, seed, fps, 'usual', w.run) })
  for (const noise of ['good', 'poor']) for (const way of ['normal', 'slow', 'tremor']) test('camera noise', exercise, way, seed, 30, noise, WAYS[way].run)
  for (const fps of [10, 30, 60]) for (const other of FITS[exercise]) test('something else', exercise, other, seed, fps, 'usual', OTHER[other].run)
  // tracking faults, in the second of three repetitions of 2.7 s each
  const ways = {
    'hidden for 0.2 s': (s, a) => s.fault(a + 0.5, a + 0.7, { hidden: CHAIN[exercise] }),
    'hidden for 1 s at the top': (s, a) => s.fault(a + 0.95, a + 1.95, { hidden: CHAIN[exercise] }),
    'one wrong picture': (s, a) => s.fault(a + 0.6, a + 0.6 + 0.04, { spike: true }),
    'camera stands still 0.3 s': (s, a) => s.fault(a + 0.6, a + 0.9, { frozen: true }),
    'left and right swapped 0.2 s': (s, a) => s.fault(a + 0.6, a + 0.8, { change: swapLeftRight }),
  }
  for (const fps of [15, 30]) for (const [label, fault] of Object.entries(ways)) test('tracking faults, repetition stays visible', exercise, label, seed, fps, 'usual', (s) => { s.rep(); const a = s.now(); s.rep(); fault(s, a); s.rep() })
  // The way there is never seen: a counter must not claim these
  for (const fps of [15, 30]) {
    test('not enough evidence', exercise, 'whole repetition hidden', seed, fps, 'usual', (s) => { const a = s.now(); s.rep({ counts: false }); s.fault(a + 0.1, a + 2.6, { hidden: CHAIN[exercise] }) })
    test('not enough evidence', exercise, 'start seen, lost, seen at the target', seed, fps, 'usual', (s) => { const a = s.now(); s.rep({ out: 1.3, hold: 2, counts: false }); s.fault(a + 0.1, a + 2.4, { hidden: CHAIN[exercise] }) })
    test('not enough evidence', exercise, 'starts at the target', seed, fps, 'usual', (s) => { s.parts.length = 0; s.go(s.ex.full, 0.001); s.parts[0].from = 0; s.parts[0].pose = () => ({ ...s.ex.rest, ...s.ex.full }); s.wait(1.5).to(0, 1.4).wait(1) })
    test('not enough evidence', exercise, 'another person is measured', seed, fps, 'usual', (s) => { const a = s.now(), o = story(exercise, seed); o.wait(1); o.rep(); s.wait(6); const pose = (t) => { const x = t - a - 0.8; const p = o.parts.find((q) => x >= q.from && x < q.to); return p ? p.pose(x) : o.ex.rest }; s.fault(a + 0.8, a + 5, { change: otherPerson(pose, o.ex.yaw) }) })
    test('not enough evidence', exercise, 'the other limb moves', seed, fps, 'usual', (s) => { if (['squat'].includes(exercise)) return s.wait(3); const turn = Object.fromEntries(Object.entries(s.ex.full).map(([k, v]) => [`l${k.slice(1)}`, v])), rest = Object.fromEntries(Object.keys(turn).map((k) => [k, s.ex.rest[k] ?? 0])); for (let i = 0; i < 3; i++) s.go(turn, 1.2).go(rest, 1.3).wait(0.6); return s })
    test('not enough evidence', exercise, 'wrong pictures again and again', seed, fps, 'usual', (s) => { const a = s.now(); s.wait(10); for (let i = 0; i < 9; i++) s.fault(a + i + 0.3, a + i + 0.34, { spike: true }) })
  }
}

if (!isMainThread) parentPort.postMessage({ rows, cost: { old: average(cost.old), new: average(cost.new) } })
else {
  const parts = await Promise.all(Object.keys(EXERCISES).map((exercise) => new Promise((done, fail) => new Worker(new URL(import.meta.url), { workerData: exercise, argv: process.argv.slice(2) }).once('message', done).once('error', fail))))
  rows = parts.flatMap((p) => p.rows)
  report({ old: average(parts.map((p) => p.cost.old)), new: average(parts.map((p) => p.cost.new)) })
}
function average(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0 }

function report(work) {
const pct = (v) => (v == null ? '-' : `${(100 * v).toFixed(1)} %`), out = {}
function table(title, key, filter = () => true) {
  const names = [...new Set(rows.filter(filter).map((r) => r[key]))], lines = []
  for (const name of names) for (const which of ['old', 'new']) {
    const list = rows.filter((r) => filter(r) && r[key] === name && r.which === which), t = total(list), min = list.reduce((s, r) => s + r.minutes, 0)
    lines.push({ [key]: name, counter: which, clips: list.length, ...t, wrongPerMinute: (t.wrong + t.twice) / min })
  }
  out[title] = lines
  console.log(`\n${title}`); console.table(lines.map((l) => ({ [key]: l[key], counter: l.counter, clips: l.clips, real: l.real, right: l.right, missed: l.missed, wrong: l.wrong, twice: l.twice, precision: pct(l.precision), recall: pct(l.recall), F1: pct(l.f1), 'late ms': l.lateMs, 'wrong/min': l.wrongPerMinute.toFixed(2) })))
}
console.log(`MADE-UP movements, seeds ${seeds.join(', ')}${tune ? ' (tuning set)' : ' (check set)'}`)
table('Everything', 'group')
table('Repetitions by way of moving', 'label', (r) => r.group === 'repetitions')
table('Repetitions by pictures a second', 'fps', (r) => r.group === 'repetitions')
table('Repetitions by exercise', 'exercise', (r) => r.group === 'repetitions')
table('Camera noise', 'noise', (r) => r.group === 'camera noise')
table('Something else than the exercise', 'label', (r) => r.group === 'something else')
table('Tracking faults, repetition stays visible', 'label', (r) => r.group.startsWith('tracking'))
table('Not enough evidence', 'label', (r) => r.group === 'not enough evidence')
console.log(`\nwork for one picture: old ${work.old.toFixed(4)} ms, new ${work.new.toFixed(4)} ms (on this computer, without the pose model)`)
const file = process.argv.find((x) => x.startsWith('json='))?.slice(5); if (file) writeFileSync(file, JSON.stringify({ seeds, tables: out, msPerPicture: work }, null, 1))
}
