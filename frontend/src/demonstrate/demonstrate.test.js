// Create by demonstration, with made-up recordings only: this checks the logic, not a real camera.
//   node --test src/demonstrate/demonstrate.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze, angleOf, poseOf, swapSides } from './analyze.js'
import { SAMPLES, reading, sample } from './samples.js'
import { PROFILES, savePlan, saveTemplate, shelf, usePlan } from './templates.js'
import { setAngle, timing } from '../body/motion.js'

const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a}, expected ${b} ± ${e}`)
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }
const table = []
// What the app's own measuring reads from the two end positions without any noise
const ends = (s, m, side) => [0, 1].map((u) => angleOf(reading(s.pose(u, 0), { yaw: s.yaw, mirrored: s.mirrored }), m, side))

for (const [name, s] of Object.entries(SAMPLES)) test(`${name}: ${s.label}`, () => {
  const r = analyze(sample(name)), w = s.truth
  table.push({ sample: name, expected: w.none ? 'nothing' : `${w.side} ${w.movement} ${ends(s, w.movement, w.side === 'left' ? 'left' : 'right').map(Math.round).join('-')}, ${w.reps} reps`, found: r.ok ? `${r.both ? 'both' : r.main.side} ${r.main.movement} ${r.angles.start}-${r.angles.end}, ${r.good} reps, ${r.reps.length - r.good} left out` : r.why, sure: r.sure ?? '' })
  if (w.none) { assert.equal(r.ok, false); assert.ok(r.why.length > 10); return }
  assert.ok(r.ok, r.why); assert.equal(r.good, w.reps); assert.equal(r.reps.length - r.good, w.left ?? 0)
  if (name === 'squat') { assert.ok(['knee_flexion', 'hip_flexion_extension'].includes(r.main.movement)); assert.ok(r.questions.some((q) => q.kind === 'joint'), 'asks knee or hip') } else {
    assert.equal(r.main.movement, w.movement); if (w.side === 'both') assert.ok(r.both); else assert.equal(r.main.side, w.side)
    const [start, end] = ends(s, w.movement, r.main.side); near(r.angles.start, start, w.within ?? 4, 'start'); near(r.angles.end, end, w.within ?? 4, 'peak')
  }
})
test('the samples side by side', () => console.table(table))

test('a clean curl: right elbow moves on the figure, nothing else, with its timing', () => {
  const r = analyze(sample('curl')), [a, b] = [r.motion.keys[0].pose, r.motion.keys.at(-1).pose]
  assert.ok(r.sure, r.doubts.join()); near(a.rElbow, 10, 5, 'start'); near(b.rElbow, 131, 4, 'peak, as the camera reads it')
  for (const k of Object.keys(a)) if (k !== 'rElbow') assert.equal(a[k], b[k], k)
  near(timing(r.motion).total, 2.6, 0.5, 'seconds'); assert.equal(r.motion.keys.at(-1).hold, 0)
})
test('both arms: both move, and the pause at the top is found', () => {
  const p = analyze(sample('raise')).motion.keys.at(-1); near(p.pose.rShoulderAbd, 92, 5, 'right'); near(p.pose.lShoulderAbd, 92, 5, 'left'); near(p.hold, 0.8, 0.4, 'pause')
})
test('an arm going forward and overhead is one smooth way, without a jump to the side', () => {
  const k = analyze(sample('forward')).motion.keys; near(k.at(-1).pose.lShoulder, 150, 7, 'overhead'); for (const x of k) near(x.pose.lShoulderAbd, 10, 12, 'side')
})
test('squat with the knee chosen: hips, knees, ankles and trunk all move', () => {
  const r = analyze(sample('squat'), { choice: { movement: 'knee_flexion', side: 'right' } }), p = r.motion.keys.at(-1).pose
  near(p.rKnee, 88, 6, 'knee'); near(p.lKnee, 88, 6, 'other knee'); near(p.rHip, 90, 9, 'hip'); near(p.trunk, 26, 6, 'trunk'); near(p.rAnkle, 24, 7, 'ankle')
  const off = analyze(sample('squat'), { choice: { movement: 'knee_flexion', side: 'right' }, include: { trunk: false } }).motion.keys; assert.equal(off[0].pose.trunk, off.at(-1).pose.trunk)
})
const jointsOf = (r) => r.joints.map((j) => `${j.side} ${j.movement} ${j.how}`).sort()
test('jumping jacks are one movement of four joints, not one arm', () => {
  const r = analyze(sample('jack')); assert.deepEqual(jointsOf(r), ['left hip_abduction line', 'left shoulder_elevation line', 'right hip_abduction line', 'right shoulder_elevation line'])
  assert.equal(r.side, 'both'); assert.equal(r.alternates, false); assert.match(r.name, /Jumping Jack/)
})
test('a curl and then a press: both joints belong to it, each in its own order', () => {
  const r = analyze(sample('press')); assert.deepEqual(jointsOf(r), ['left elbow_flexion path', 'left shoulder_elevation line', 'right elbow_flexion path', 'right shoulder_elevation line']); assert.ok(r.motion.keys.length > 2, 'the way through the middle is kept')
})
test('marching is one movement in turns, and the figure shows both turns', () => {
  const r = analyze(sample('march')), k = r.motion.keys; assert.equal(r.alternates, true); assert.equal(r.side, 'both'); assert.equal(k.length, 4)
  assert.ok(k[1].pose.rKnee > 60 && k[1].pose.lKnee < 20 && k[3].pose.lKnee > 60 && k[3].pose.rKnee < 20)
})
test('one arm with the other leg: the arm is found, and the leg is asked about', () => {
  const r = analyze(sample('reach')); assert.equal(r.side, 'right'); assert.ok(r.questions.some((q) => /hip/.test(q.id ?? '')), JSON.stringify(r.questions))
})
test('leaning back during a curl is asked about, not added', () => {
  const r = analyze(sample('lean')); assert.ok(r.questions.some((q) => q.id === 'trunk')); assert.equal(r.motion.keys[0].pose.trunk, r.motion.keys.at(-1).pose.trunk)
  assert.equal(r.motion.keys[0].pose.lShoulder, r.motion.keys.at(-1).pose.lShoulder); assert.notEqual(analyze(sample('lean'), { include: { trunk: true } }).motion.keys.at(-1).pose.trunk, r.motion.keys[0].pose.trunk)
})
test('a single curl is never presented as three steady ones', () => { const r = analyze(sample('once')); assert.equal(r.good, 1); assert.equal(r.sure, false); assert.match(r.doubts.join(), /Only 1 complete/) })
test('an unfinished movement becomes a partial draft', () => { const r = analyze(sample('curl').filter((f) => f.t < 2500)); assert.ok(r.ok); assert.equal(r.partial, true); assert.match(r.doubts.join(), /partial draft/) })
test('a mirror picture can be corrected', () => { const r = analyze(sample('mirror'), { swap: true }); assert.equal(r.main.side, 'right'); near(r.angles.end, 131, 4, 'peak'); assert.deepEqual(swapSides(swapSides(sample('curl')[40])).image[14].y, sample('curl')[40].image[14].y) })
test('leaving out a repetition and trimming change the count', () => {
  assert.equal(analyze(sample('curl'), { rejected: [1] }).good, 2); assert.equal(analyze(sample('curl'), { trim: [0, 7200] }).good, 2)
})
test('irregular picture times and dropped pictures do not change the result', () => {
  const f = sample('curl').filter((_, i) => i % 7 !== 3 && i % 11 !== 5).map((x, i) => ({ ...x, t: x.t + (i % 3) * 6 })), r = analyze(f); assert.equal(r.good, 3); near(r.angles.end, 131, 4, 'peak')
})
test('points on top of each other give no angle, not a wrong one', () => {
  const f = sample('curl').map((x) => { const world = [...x.world], image = [...x.image]; world[14] = { ...world[12] }; image[14] = { ...image[12] }; return { ...x, world, image } })
  const r = analyze(f, { choice: { movement: 'elbow_flexion', side: 'right' } }); assert.equal(r.ok, false)
})
test('the figure takes the directions of the limbs back from the points', () => {
  const pose = { rShoulderAbd: 40, rShoulder: 30, lShoulder: 70, lShoulderAbd: 5, rHip: 50, lHipAbd: 25, trunk: 20 }
  for (const yaw of [0, -50, 70]) { const p = poseOf(reading(pose, { yaw })); for (const [k, v] of Object.entries(pose)) near(p[k], v, 1.5, `${k} at ${yaw}`) }
})
test('two patients use one template independently; the original never changes', () => {
  const store = memory(), r = analyze(sample('curl')), draft = { name: 'Curl', motion: r.motion, observed: { movement: 'elbow_flexion', side: 'right', start: 10, end: 125, reps: 3, image: 'x' } }
  assert.throws(() => saveTemplate(draft, store), /Review/); const t = saveTemplate({ ...draft, reviewed: true }, store), before = JSON.stringify(shelf(store).templates[0])
  assert.ok(!/visibility|image|world/.test(before)); assert.ok(before.length < 3500)
  const [a, b] = PROFILES.map((p) => usePlan(t.id, p.id, store)); assert.ok(Object.values(a.goals).every((x) => x === null), 'no goal is filled in')
  savePlan({ ...a, goals: { ...a.goals, reps: 8, target: 90 }, motion: setAngle(a.motion, 1, 'rElbow', 90) }, store)
  assert.equal(JSON.stringify(shelf(store).templates[0]), before); assert.deepEqual(usePlan(t.id, PROFILES[1].id, store), b)
  assert.equal(usePlan(t.id, PROFILES[0].id, store).goals.reps, 8)
  saveTemplate({ ...t, name: 'Curl 2', motion: setAngle(t.motion, 1, 'rElbow', 110), reviewed: true }, store)
  assert.equal(shelf(store).templates.length, 1); assert.deepEqual(usePlan(t.id, PROFILES[1].id, store), b); assert.equal(usePlan(t.id, 'someone-real', store), null)
})
