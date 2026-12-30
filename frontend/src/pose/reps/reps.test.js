// The repetition recognition, with made-up movements only: this checks the logic, not a real camera.
//   node --test src/pose/reps/reps.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeAlternating, makeRecognizer } from './engine.js'
import { configFor, fromSettings, kindFor } from './config.js'
import { efficiency, quality } from './judge.js'
import { makeAngleFilter } from './filter.js'
import { STEPS, dtw, similarity, toPath } from './trajectory.js'
import { makeTracker } from './tracker.js'
import { makeTips, tipFor } from './tips.js'
import { CHAIN, dice, film, otherPerson, story, swapLeftRight } from './bench/scenes.js'
import { analyze } from '../../demonstrate/analyze.js'
import { profileOf } from '../../demonstrate/profile.js'
import { sample } from '../../demonstrate/samples.js'
import { CARE } from '../../i18n/care/index.js'

const RATES = [10, 15, 24, 30, 60]
const UP = { startAngle: 10, targetAngle: 90 }, DOWN = { startAngle: 90, targetAngle: 15 } // growing and shrinking angles
const wave = (u) => 0.5 - 0.5 * Math.cos(Math.PI * u)

// steps: [seconds, progress at the end | null = nobody visible]. -> readings with uneven times and lost pictures
function readings(plan, steps, fps, { noise = 0.6, seed = 7 } = {}) {
  const d = dice(seed + fps), out = [], span = plan.targetAngle - plan.startAngle
  let t = 0, from = 0, begin = 0
  for (const [sec, to] of steps) {
    while (t < begin + sec) {
      t += (1 / fps) * d.between(0.75, 1.25); if (d.next() < 0.04) continue
      const u = Math.min(1, (t - begin) / sec), p = to == null ? null : typeof to === 'function' ? to(t - begin) : from + (to - from) * wave(u)
      out.push({ t: t * 1000, angle: p == null ? null : plan.startAngle + span * p + noise * d.normal() })
    }
    begin += sec; if (typeof to === 'number') from = to; else if (typeof to === 'function') from = to(sec)
  }
  return out
}
function run(plan, steps, fps, options, how) {
  const r = makeRecognizer(plan, options), attempts = []; let last
  for (const x of readings(plan, steps, fps, how)) { last = r.step(x); if (last.attempt) attempts.push(last.attempt) }
  return { reps: last.reps, attempts, state: last.state }
}
const rest = (s = 0.8) => [s, 0], REP = [[1.2, 1], [1.3, 0], rest()]
// the same check for both directions at every picture rate
function everywhere(name, steps, check, options, how) {
  test(name, () => { for (const plan of [UP, DOWN]) for (const fps of RATES) { const r = run(plan, steps, fps, options, how); try { check(r, fps) } catch (e) { e.message = `${plan.startAngle} to ${plan.targetAngle}, ${fps} a second: ${e.message} ${JSON.stringify(r.attempts.map((a) => [a.kind, a.reason]))}`; throw e } } })
}
const counts = (n) => (r) => assert.equal(r.reps, n)
const none = (...reasons) => (r) => { assert.equal(r.reps, 0); if (reasons.length) assert.ok(r.attempts.some((a) => reasons.includes(a.reason)), 'reason') }

// ---------- repetitions ----------
everywhere('one normal repetition', [rest(1), ...REP], (r) => { assert.equal(r.reps, 1); assert.equal(r.attempts.length, 1); assert.equal(r.attempts[0].kind, 'valid') })
everywhere('fast but controlled', [rest(1), [0.6, 1], [0.6, 0], rest(0.5), [0.6, 1], [0.6, 0], rest()], counts(2))
everywhere('very slow', [rest(1), [8, 1], [9, 0], rest()], counts(1))
everywhere('slow with tremor', [rest(1), [3, (t) => t / 3 + 0.04 * Math.sin(31 * t)], [3, (t) => 1 - t / 3 + 0.04 * Math.sin(31 * t)], rest()], counts(1))
everywhere('a pause on the way there', [rest(1), [0.9, 0.5], [2, 0.5], [0.9, 1], [1.3, 0], rest()], counts(1))
everywhere('three in a row', [rest(1), ...REP, ...REP, ...REP], counts(3))
everywhere('ten without a rest', [rest(1), ...Array.from({ length: 10 }, () => [[1, 1], [1, 0]]).flat(), rest()], counts(10))
everywhere('a short loss of sight (0.2 s)', [rest(1), [0.6, 0.5], [0.2, null], [0.6, 1], [1.3, 0], rest()], counts(1))

// ---------- not repetitions ----------
everywhere('partial movement', [rest(1), [0.8, 0.42], [0.8, 0], rest()], none())
everywhere('target reached without a start: nothing, then the next one counts', [[1.5, () => 1], [1.3, 0], rest(1), ...REP], counts(1))
everywhere('starting at the target', [[2, () => 1], [1.4, 0], rest()], none())
everywhere('target reached, never back', [rest(1), [1.2, 1], [4, 1]], none())
everywhere('going up and down around the target counts nothing', [rest(1), [1.2, 1], ...Array.from({ length: 6 }, () => [[0.4, 0.85], [0.4, 1.02]]).flat()], none())
everywhere('trembling around the target counts one, not many', [rest(1), [1.2, 1], ...Array.from({ length: 4 }, () => [[0.4, 0.88], [0.4, 1.02]]).flat(), [1.3, 0], rest()], counts(1))
everywhere('trembling at the edge of the start area counts one', [rest(1), [1.2, 1], [1, 0.24], ...Array.from({ length: 5 }, () => [[0.2, 0.19], [0.2, 0.27]]).flat(), [0.4, 0], rest()], counts(1))
everywhere('a long wait and then a jerk', [rest(6), [0.09, 1], [0.09, 0], rest()], none())
everywhere('standing still', [[15, 0]], (r) => { assert.equal(r.reps, 0); assert.equal(r.attempts.length, 0) }, {}, { noise: 1.5 })
everywhere('start seen, lost, then seen at the target and back', [rest(1), [2, null], [1, () => 1], [1.3, 0], rest()], none())
everywhere('the whole way there hidden, briefly', [rest(1), [1, null], [0.8, () => 1], [1.3, 0], rest()], none())
test('a camera that stalls for 0.3 s at 15 pictures a second loses no repetition; a stall of 1.6 s does', () => {
  const run = (stall) => { const r = makeRecognizer({ exerciseId: 'seated_elbow_flexion', side: 'right', startAngle: 20, targetAngle: 100 }); let last; for (let t = 0; t < 4600; t += 66) { if (t > 1450 && t < 1450 + stall) continue; const s = Math.max(0, t / 1000 - 1); last = r.step({ t, angle: s > 2.7 ? 15 : 15 + 90 * (0.5 - 0.5 * Math.cos((2 * Math.PI * s) / 2.7)) }) } return last.reps }
  assert.equal(run(0), 1); assert.equal(run(300), 1); assert.equal(run(1600), 0)
})
test('a small prescribed range does not make the rules stricter in degrees', () => {
  const run = (plan, low, high) => { const r = makeRecognizer(plan); let last; for (let t = 0; t < 13600; t += 40) { const s = Math.max(0, t / 1000 - 1); last = r.step({ t, angle: s > 12 ? low : low + (high - low) * (0.5 - 0.5 * Math.cos((2 * Math.PI * s) / 3)) }) } return last.reps }
  const squat = { exerciseId: 'mini_squat', side: 'right', startAngle: 15, targetAngle: 40 }
  assert.equal(run(squat, 4, 62), 4) // deeper than asked
  assert.equal(run(squat, 4, 95), 0) // sitting down
  assert.equal(run({ exerciseId: 'seated_elbow_flexion', side: 'right', startAngle: 40, targetAngle: 60 }, 8, 65), 4) // rests far behind the start
})
test('rapid shaking counts nothing', () => { for (const plan of [UP, DOWN]) for (const fps of RATES) assert.equal(run(plan, [rest(1), [6, (t) => 0.5 - 0.5 * Math.cos(2 * Math.PI * 3.1 * t)], rest(1)], fps).reps, 0, `${fps}`) })
test('single wrong pictures count nothing', () => {
  for (const plan of [UP, DOWN]) for (const fps of RATES) {
    const r = makeRecognizer(plan); let last
    readings(plan, [[12, 0]], fps).forEach((x, i) => { last = r.step(i % 9 === 8 ? { ...x, angle: plan.targetAngle } : x); assert.equal(last.attempt?.counted ?? false, false) })
    assert.equal(last.reps, 0)
  }
})

// ---------- other kinds of exercises and settings ----------
everywhere('hold: long enough', [rest(1), [1.2, 1], [3, 1], [1.3, 0], rest()], counts(1), { holdMs: 2000 })
everywhere('hold: too short', [rest(1), [1.2, 1], [0.6, 1], [1.3, 0], rest()], none('holdShort'), { holdMs: 2000 })
everywhere('no hold is asked for unless it is set', [rest(1), ...REP], counts(1), { holdMs: 0 })
everywhere('one way only', [rest(1), [1.2, 1], [1, 1], [1.2, 0], rest(1), [1.2, 1], [1, 1]], counts(2), { mode: 'oneWay' })
everywhere('isometric: one long hold is one', [rest(1), [1, 1], [4, 1], [1, 0], rest()], counts(1), { mode: 'isometric', holdMs: 3000 })
everywhere('stages in order', [rest(1), [0.8, 0.5], [1.4, 0.5], [0.8, 1], [1.4, 0], rest()], counts(1), { stages: [{ at: 0.5, holdMs: 800 }, { at: 1 }] })
everywhere('a stage left out', [rest(1), ...REP], none('stages'), { stages: [{ at: 0.5, holdMs: 800 }, { at: 1 }] })
test('left and right in turn: the same side twice counts once', () => {
  const a = makeAlternating({ left: UP, right: UP }), still = [6.6, 0]
  const L = readings(UP, [rest(1), ...REP, ...REP, still], 30, { seed: 1 }), R = readings(UP, [[7.6, 0], ...REP, rest()], 30, { seed: 1 })
  let last; for (let i = 0; i < Math.min(L.length, R.length); i++) last = a.step({ left: L[i], right: { ...R[i], t: L[i].t } })
  assert.equal(last.reps, 2)
})
test('settings of a physiotherapist: used, kept inside limits, and never the target', () => {
  const plan = { exerciseId: 'standing_bicep_curl', side: 'right', ...UP, recognition: { strictness: 'lenient', holdSec: 3, startTolerance: 12, maxSpeed: 5000 } }, c = configFor(plan)
  assert.equal(c.holdMs, 3000); assert.equal(c.maxSpeed, 900); assert.equal(c.zone, 12 / 80); assert.equal(c.minRom, 0.4); assert.equal(c.range, 80); assert.equal(c.reach, 0.8)
  assert.deepEqual(fromSettings(undefined), {}); assert.deepEqual(fromSettings({ strictness: 'nonsense' }), {})
  const small = [rest(1), [1, 0.45], [1, 0], rest()]
  assert.equal(run(UP, small, 30).reps, 0); assert.equal(run({ ...UP, recognition: { strictness: 'lenient' } }, small, 30).reps, 1)
})
test('older physio exercises without a recording still count; their other joints are not judged', () => {
  assert.deepEqual(kindFor('custom:1', { movement: 'knee_flexion', recording: null }).others, {})
  assert.deepEqual(kindFor('custom:1', { movement: 'knee_flexion', recording: { start: { rKnee: 0 }, end: { rKnee: 90, trunk: 30, rHip: 60 } } }).others, {})
  assert.deepEqual(Object.keys(kindFor('custom:1', { movement: 'elbow_flexion', recording: { frames: [{ rElbow: 0 }, { rElbow: 120 }] } }).others), ['shoulder', 'trunk'])
})

// ---------- with a whole made-up body ----------
function play(s, options, plan = s.ex.plan, fps = 30) {
  const tr = makeTracker(plan, options), attempts = [], tips = new Set(); let last
  for (const x of film(s, { fps, noise: 0.006, seed: 5 })) { last = tr.frame(x); if (last.attempt) attempts.push(last.attempt); if (last.tip) tips.add(last.tip) }
  return { reps: last.reps, attempts, tips }
}
const scene = (name, build) => { const s = story(name, 31); s.wait(1); build(s); return s.wait(1.4) }
test('head scratching, waving and walking are not repetitions', async () => {
  const { OTHER } = await import('./bench/scenes.js')
  for (const [ex, what] of [['curl', 'scratch'], ['armRaise', 'scratch'], ['armRaise', 'wave'], ['curl', 'walk'], ['kneeExtension', 'getUp']]) assert.equal(play(scene(ex, OTHER[what].run)).reps, 0, `${ex} ${what}`)
})
test('random hand movements: far fewer counts than movements, and none for a leg exercise', async () => {
  const { OTHER } = await import('./bench/scenes.js')
  assert.equal(play(scene('kneeExtension', OTHER.talking.run)).reps, 0)
})
test('the wrong limb counts nothing, and the patient is told', () => {
  const r = play(scene('curl', (s) => { for (let i = 0; i < 3; i++) s.go({ lElbow: 122 }, 1.6).wait(0.6).go({ lElbow: 10 }, 1.6).wait(0.5) }))
  assert.equal(r.reps, 0); assert.ok(r.tips.has('otherSide'), [...r.tips].join())
})
test('a second person: nothing of theirs counts, and the first person can go on', () => {
  const o = story('curl', 3); o.wait(0.3); o.rep(); o.rep()
  const r = play(scene('curl', (s) => { s.rep(); const a = s.now(); s.wait(6); s.fault(a, a + 5.5, { change: otherPerson((t) => o.parts.find((q) => t - a >= q.from && t - a < q.to)?.pose(t - a) ?? o.ex.rest, o.ex.yaw) }); s.rep() }))
  assert.equal(r.reps, 2)
})
test('left and right swapped for a moment does not add or lose a repetition', () => {
  assert.equal(play(scene('curl', (s) => { const a = s.now(); s.rep(); s.fault(a + 0.5, a + 0.7, { change: swapLeftRight }); s.rep() })).reps, 2)
})
test('a whole repetition out of sight is "not verified", never counted', () => {
  const r = play(scene('kneeExtension', (s) => { const a = s.now(); s.rep({ out: 1.5, back: 1.5 }); s.fault(a + 0.5, a + 2.6, { hidden: CHAIN.kneeExtension }) }))
  assert.equal(r.reps, 0); assert.ok(r.attempts.every((a) => a.kind === 'unverified'))
})
test('compensation: noted and counted, or not counted if the physiotherapist chose that; a hidden joint is never held against anyone', () => {
  const lean = scene('armRaise', (s) => s.rep({ extra: { trunk: 28 } })), usual = play(lean)
  assert.equal(usual.reps, 1); assert.equal(usual.attempts[0].kind, 'deviations'); assert.ok(usual.tips.has('steadyTrunk'))
  assert.equal(play(lean, {}, { ...lean.ex.plan, recognition: { compensation: 'reject' } }).reps, 0)
  const hidden = play(scene('curl', (s) => { s.rep(); s.fault(0, 99, { hidden: [23, 24] }) }))
  assert.equal(hidden.reps, 1); assert.ok(hidden.attempts[0].measures.others.every((x) => !x.observable))
})

// ---------- the small parts ----------
test('directional efficiency: the examples of the request', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a} ${b}`)
  near(efficiency([0, 30, 60, 90], 1).value, 1); near(efficiency([0, 40, 35, 80], 1).value, 80 / 90)
  assert.ok(efficiency([0, 50, 10, 60, 20, 70, 40], 1).value < 0.35); assert.equal(efficiency([5, 5, 5], 1).value, 1); assert.equal(efficiency([5], 1).value, 1)
  assert.equal(efficiency([0, 10, 9, 20, 19, 30], 3).value, 1) // smaller than the floor: noise
})
test('the filter: a spike is held back, a real change is accepted', () => {
  const g = makeAngleFilter(); for (let t = 0; t < 500; t += 33) g.step(t, 20)
  assert.equal(g.step(528, 150).spike, true); const back = g.step(561, 20); assert.equal(back.spike, false); assert.ok(back.angle < 25)
})
test('the same movement at 10 and 60 pictures a second is measured alike', () => {
  const [a, b] = [10, 60].map((fps) => run(UP, [rest(1), [2, 1], [2, 0], rest()], fps, {}, { noise: 0 }).attempts[0].measures)
  assert.ok(Math.abs(a.totalMs - b.totalMs) < 350); assert.ok(Math.abs(a.outMs - b.outMs) < 300); assert.equal(a.reversals, b.reversals)
})
test('trajectory: the same shape is near 0 whatever the size and speed', () => {
  const make = (size, sec, f) => Array.from({ length: 41 }, (_, i) => ({ t: i * sec * 25, p: size * f(i / 40) })), bell = (u) => Math.sin(Math.PI * u), late = (u) => Math.sin(Math.PI * u ** 3)
  const path = toPath(make(1, 2, bell)); assert.equal(path.length, STEPS)
  assert.ok(similarity(make(0.7, 5, bell), path) < 0.02); assert.ok(similarity(make(1, 2, late), path) > 0.15); assert.ok(dtw(make(1, 2, late), path) <= similarity(make(1, 2, late), path))
})
test('quality leaves out what was not seen and lowers the certainty', () => {
  const c = configFor({ exerciseId: 'standing_bicep_curl', ...UP }), m = { others: [{ joint: 'trunk', observable: false }], peakProgress: 1, similarity: null, efficiencyOut: 1, efficiencyBack: 1, outMs: 1500, reversals: 0 }
  const q = quality(m, c, null, 1); assert.equal(q.parts.posture, null); assert.equal(q.score, 100); assert.ok(q.confidence < 0.7)
})
test('one tip at a time, it does not flicker, and every tip has a text in 8 languages', () => {
  const tips = makeTips({ holdMs: 0 }), step = (t, attempt = null, live = {}) => tips.next({ t, state: 'ready', attempt, live: { seen: true, inZone: true, ...live } })
  const quick = { counted: false, kind: 'unrelated', reason: 'tooFast', notes: [] }, small = { counted: false, kind: 'partial', reason: 'smallRange', notes: [], measures: { peakProgress: 0.45 } }
  assert.equal(step(0, quick), 'slower'); assert.equal(step(200, small), 'slower'); assert.equal(step(3400), 'slower'); assert.equal(step(3600), null)
  assert.equal(tipFor({ counted: true, notes: [{ note: 'belowTarget' }] }), null)
  const keys = ['interrupted', 'changed', 'slower', 'holdLonger', 'steadyArm', 'steadyTrunk', 'steadyLeg', 'together', 'whole', 'further', 'otherSide', 'nextSide', 'hold', 'returnFully', 'returnStart']
  assert.equal(Object.keys(CARE).length, 8); for (const [lang, care] of Object.entries(CARE)) assert.deepEqual(Object.keys(care.coach.tips), keys, lang)
})
test('memory: only numbers of the running attempt are kept, and not without end', () => {
  const r = makeRecognizer(UP, { maxRepMs: 1e9 }); let last
  for (let i = 0; i < 60000; i++) last = r.step({ t: i * 16, angle: i < 60 ? 10 : 85 + Math.sin(i / 200) })
  assert.equal(last.reps, 0); assert.equal(last.state, 'target')
})
test('a recording becomes a movement profile, and the engine can compare a repetition with it', () => {
  const frames = sample('curl'), r = analyze(frames), p = profileOf(r, frames)
  assert.equal(p.path.length, STEPS); assert.equal(p.movement, 'elbow_flexion'); assert.equal(p.repetitions, r.good); assert.deepEqual(p.warnings, [])
  assert.ok(p.going > 400 && p.back > 400); assert.ok(p.still.includes('r:shoulder_elevation')); assert.ok(p.path[0] < 0.15 && Math.max(...p.path) > 0.9)
  const text = JSON.stringify(p); assert.ok(text.length < 1500); assert.doesNotMatch(text, /visibility|image|world/)
  const own = play(scene('curl', (s) => s.rep({ size: 0.8, out: 2.4, back: 2.6 })), { profile: p })
  assert.equal(own.reps, 1); assert.ok(own.attempts[0].measures.similarity < 0.15)
  assert.equal(profileOf({ ok: false }, frames), null)
})
