// Several joints as one movement, with made-up movements only: this checks the logic, not a real camera.
//   node --test src/pose/reps/group.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { measureAngle, registerCustomExercises } from '../angles.js'
import { groupsFor, checkMotion, choiceOf, fromChoice, sideChoices } from '../../shared/motion.js'
import { makeTracker } from './tracker.js'
import { reading } from '../../demonstrate/samples.js'
import { film, story } from './bench/scenes.js'

const J = (movement, side, start, end, how = 'line') => ({ movement, side, start, end, how })
const JACK = [J('shoulder_elevation', 'right', 12, 150), J('shoulder_elevation', 'left', 12, 150), J('hip_abduction', 'right', 4, 24), J('hip_abduction', 'left', 4, 24)]
const DOG = [J('shoulder_elevation', 'right', 10, 90), J('hip_flexion_extension', 'left', 0, 45)] // right arm with left leg
registerCustomExercises([
  { id: 'custom:jack', movement: 'shoulder_elevation', side: 'both', motion: { joints: JACK }, pose: { frames: [{}, {}], times: { move: [0, 0.5], hold: [0, 0], back: 0.5 } } },
  { id: 'custom:cross', movement: 'shoulder_elevation', side: 'right', motion: { joints: DOG } },
])
const plans = {
  curl: { exerciseId: 'standing_bicep_curl', side: 'both', startAngle: 10, targetAngle: 95 },
  raise: { exerciseId: 'standing_shoulder_abduction', side: 'both', startAngle: 10, targetAngle: 90 },
  turns: { exerciseId: 'standing_shoulder_abduction', side: 'both', rhythm: 'alternating', startAngle: 10, targetAngle: 90 },
  jack: { exerciseId: 'custom:jack', side: 'both', startAngle: 12, targetAngle: 150 },
  cross: { exerciseId: 'custom:cross', side: 'right', startAngle: 10, targetAngle: 90 },
}
const REST = { rShoulderAbd: 10, lShoulderAbd: 10, rElbow: 10, lElbow: 10, rHipAbd: 4, lHipAbd: 4, rShoulder: 0, lShoulder: 0, rHip: 0, lHip: 0, rKnee: 0, lKnee: 0, trunk: 0 }
const UP = { rShoulderAbd: 152, lShoulderAbd: 152, rHipAbd: 25, lHipAbd: 25 }
function play(plan, build, { fps = 30, seed = 5, yaw = 0 } = {}) {
  const s = story('armRaise', seed); s.ex.yaw = yaw; s.go(REST, 0.01).wait(1); build(s); s.go(REST, 0.3).wait(1.2)
  const tr = makeTracker(plan), counts = [], tips = new Set(), attempts = []; let last
  for (const f of film(s, { fps, noise: 0.006, seed })) { last = tr.frame(f); if (last.completed) counts.push(last.completed); if (last.tip) tips.add(last.tip); if (last.attempt) attempts.push(last.attempt) }
  return { reps: last.reps, counts, tips, attempts, why: attempts.map((a) => `${a.kind}/${a.reason ?? ''}/${a.detail ?? ''}`).join(' ') }
}
// What the measuring reads from the figure without noise (its hips are narrower than its shoulders)
const READ = (abd) => measureAngle('standing_shoulder_abduction', 'left', reading({ ...REST, lShoulderAbd: abd }).world)
const there = (pose, n, out = 1.2, back = 1.3, rest = 0.5) => (s) => { for (let i = 0; i < n; i++) s.go(pose, out).go(REST, back).wait(rest) }
const everywhere = (check) => { for (const fps of [10, 15, 24, 30, 60]) for (const seed of [5, 8, 13]) check({ fps, seed }) }

test('both arms together: one repetition, not two, with both sides written down', () => everywhere((o) => {
  const r = play(plans.raise, there({ rShoulderAbd: 92, lShoulderAbd: 92 }, 4), o); assert.equal(r.reps, 4, r.why)
  for (const c of r.counts) { assert.ok(c.reachedTarget); assert.ok(Math.abs(c.sides.left - READ(92)) < 7 && Math.abs(c.sides.right - READ(92)) < 7, JSON.stringify(c)) }
}))
test('both elbows', () => everywhere((o) => assert.equal(play(plans.curl, there({ rElbow: 110, lElbow: 110 }, 4), o).reps, 4)))
test('one arm only is not a repetition of both, and the patient is told', () => everywhere((o) => {
  const r = play(plans.raise, there({ rShoulderAbd: 100 }, 3), o); assert.equal(r.reps, 0, r.why)
  const b = play(plans.raise, there({ rShoulderAbd: 140, lShoulderAbd: 25 }, 3), o); assert.equal(b.reps, 0, b.why); assert.ok(b.tips.has('whole'), [...b.tips].join())
}))
test('the weaker side decides whether the target was reached', () => {
  const r = play(plans.raise, there({ rShoulderAbd: 92, lShoulderAbd: 52 }, 3)); assert.equal(r.reps, 3, r.why)
  for (const c of r.counts) { assert.equal(c.reachedTarget, false); assert.ok(Math.abs(c.peakAngle - READ(52)) < 7, JSON.stringify(c)); assert.ok(c.sides.right > 80) }
})
test('one arm a little later than the other is still one movement', () => {
  const r = play(plans.raise, (s) => { for (let i = 0; i < 4; i++) s.go({ rShoulderAbd: 50, lShoulderAbd: 20 }, 0.6).go({ rShoulderAbd: 92, lShoulderAbd: 80 }, 0.6).go({ rShoulderAbd: 85, lShoulderAbd: 92 }, 0.3).go({ rShoulderAbd: 30, lShoulderAbd: 55 }, 0.6).go(REST, 0.6).wait(0.5) })
  assert.equal(r.reps, 4, r.why)
})
test('in turns: right and left are one repetition; the same side twice is not', () => everywhere((o) => {
  const right = { rShoulderAbd: 92 }, left = { lShoulderAbd: 92 }
  const r = play(plans.turns, (s) => { for (let i = 0; i < 4; i++) { there(right, 1)(s); there(left, 1)(s) } }, o); assert.equal(r.reps, 4, r.why); assert.ok(r.counts.every((c) => c.sides.left > 80 && c.sides.right > 80))
  const b = play(plans.turns, (s) => { there(left, 1)(s); there(right, 3)(s) }, o); assert.equal(b.reps, 1, b.why); assert.equal(play(plans.turns, there(right, 4), o).reps, 0); assert.ok(play(plans.turns, there(right, 4), o).tips.has('nextSide'))
}))
test('jumping jacks: calm, at a gym pace and without a pause', () => everywhere((o) => {
  assert.equal(play(plans.jack, there(UP, 4, 1, 1, 0.4), o).reps, 4)
  const r = play(plans.jack, there(UP, 10, 0.5, 0.5, 0.02), o); if (o.fps >= 15) assert.equal(r.reps, 10, `${JSON.stringify(o)} ${r.why}`)
}))
test('jumping jacks: arms alone or legs alone do not count', () => everywhere((o) => {
  const a = play(plans.jack, there({ rShoulderAbd: 152, lShoulderAbd: 152 }, 4), o); assert.equal(a.reps, 0, `arms ${JSON.stringify(o)} ${a.why}`)
  assert.equal(play(plans.jack, there({ rHipAbd: 25, lHipAbd: 25 }, 4), o).reps, 0, 'legs')
}))
test('a one-sided movement of two limbs, and its mirror image', () => {
  const way = there({ rShoulderAbd: 92, lHip: 45 }, 3), back = there({ lShoulderAbd: 92, rHip: 45 }, 3), left = { ...plans.cross, side: 'left' }
  assert.equal(play(plans.cross, way, { yaw: 35 }).reps, 3); assert.equal(play(left, back, { yaw: -35 }).reps, 3); assert.equal(play(left, way, { yaw: 35 }).reps, 0)
  const turns = { ...plans.cross, side: 'both', rhythm: 'alternating' }, r = play(turns, (s) => { for (let i = 0; i < 3; i++) { there({ rShoulderAbd: 92, lHip: 45 }, 1)(s); there({ lShoulderAbd: 92, rHip: 45 }, 1)(s) } })
  assert.equal(r.reps, 3, r.why)
})
test('one leg out of sight: arms and the other leg still count; an arm out of sight does not', () => {
  const run = (hidden) => play(plans.jack, (s) => { const a = s.now(); there(UP, 4, 1, 1, 0.4)(s); s.fault(a, s.now(), { hidden }) }).reps
  assert.equal(run([25]), 4); assert.equal(run([13]), 0)
})

test('a hip that starts at 0 on paper: the camera reads more when standing, and it still counts', () => {
  for (const o of [{ seed: 5 }, { seed: 8, fps: 15 }, { seed: 13 }]) {
    const plan = { exerciseId: 'standing_hip_flexion', side: 'right', startAngle: 0, targetAngle: 60 }, lift = { rHip: 66, rKnee: 70 }
    const r = play(plan, there(lift, 4, 0.9, 0.9, 0.3), { ...o, yaw: 40 }); assert.equal(r.reps, 4, r.why); assert.equal(play(plan, there({ rHip: 20 }, 4, 0.9, 0.9, 0.3), { ...o, yaw: 40 }).reps, 0, 'a small swing is not a lift')
    const m = play({ ...plan, side: 'both', rhythm: 'alternating' }, (s) => { for (let i = 0; i < 4; i++) { there(lift, 1, 0.9, 0.9, 0.3)(s); there({ lHip: 66, lKnee: 70 }, 1, 0.9, 0.9, 0.3)(s) } }, { ...o, yaw: 40 }); assert.equal(m.reps, 4, m.why)
  }
})

// ---------- how it is stored ----------
test('groups: which joints are measured, for every choice of sides', () => {
  const at = (plan, ex) => groupsFor({ startAngle: 0, targetAngle: 90, ...plan }, ex).map((g) => g.joints.map((j) => `${j.side[0]}:${j.movement ?? 'x'}${j.lead ? '*' : ''}`).join(' '))
  assert.deepEqual(at({ side: 'left' }), ['l:x*']); assert.deepEqual(at({ side: 'both' }), ['r:x* l:x*']); assert.deepEqual(at({ side: 'both', rhythm: 'alternating' }), ['r:x*', 'l:x*'])
  const jack = { movement: 'shoulder_elevation', side: 'both', motion: { joints: JACK } }, cross = { movement: 'shoulder_elevation', side: 'right', motion: { joints: DOG } }
  assert.deepEqual(at({ side: 'both' }, jack), ['r:shoulder_elevation* r:hip_abduction l:shoulder_elevation* l:hip_abduction']); assert.deepEqual(at({ side: 'left' }, jack), ['l:shoulder_elevation* l:hip_abduction'])
  assert.deepEqual(at({ side: 'left' }, cross), ['l:shoulder_elevation* r:hip_flexion_extension'])
  assert.deepEqual(at({ side: 'both', rhythm: 'alternating' }, cross), ['r:shoulder_elevation* l:hip_flexion_extension', 'l:shoulder_elevation* r:hip_flexion_extension'])
})
test('a smaller target makes the other joints smaller too, a larger one never asks for more', () => {
  const end = (target) => groupsFor({ side: 'both', startAngle: 12, targetAngle: target }, { movement: 'shoulder_elevation', side: 'both', motion: { joints: JACK } })[0].joints.find((j) => j.movement === 'hip_abduction').end
  assert.equal(end(81), 14); assert.equal(end(150), 24); assert.equal(end(175), 24)
})
test('checking a motion', () => {
  const o = { movement: 'shoulder_elevation', isMovement: (m) => ['shoulder_elevation', 'hip_abduction'].includes(m) }
  assert.equal(checkMotion(null, o), null); assert.deepEqual(checkMotion({ joints: JACK, extra: 1 }, o), { joints: JACK })
  for (const bad of [{}, { joints: [] }, { joints: [J('shoulder_elevation', 'both', 0, 90)] }, { joints: [J('nonsense', 'left', 0, 90)] }, { joints: [J('hip_abduction', 'left', 0, 20)] }, { joints: [JACK[0], JACK[0]] }, { joints: [J('shoulder_elevation', 'left', 0, 5)] }, { rhythm: 'x', joints: JACK }]) assert.equal(checkMotion(bad, o), undefined, JSON.stringify(bad))
})
test('the drop-down value and back', () => {
  for (const v of ['left', 'right', 'both', 'alternating']) assert.equal(choiceOf(fromChoice(v)), v)
  assert.ok(!sideChoices('mini_squat').includes('alternating')); assert.ok(!sideChoices('standing_hip_flexion').includes('both')); assert.deepEqual(sideChoices('custom:1', 'finger_flexion'), ['left', 'right'])
})
