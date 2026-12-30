// The demonstrations: every built-in exercise shows the angles of the plan it is given, measured by
// the same code that measures the patient; feet, hands and back stay where they belong.   node --test src/show/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { EXERCISES, measureAngle, registerCustomExercises } from '../pose/angles.js'
import { LIMITS } from '../body/rig.js'
import { demoOf } from './demo.js'
import { SCENES, placed } from './scenes.js'

const { exercises } = JSON.parse(readFileSync(new URL('../../../backend/src/data/rehabilitation_exercises_mediapipe.json', import.meta.url)))
const planOf = (e, more) => ({ exerciseId: e.id, side: 'right', startAngle: e.recommended_angles_deg.start, targetAngle: e.recommended_angles_deg.target, ...more })
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} instead of ${b}`)
// the figure as the camera's body points (y down, metres do not matter for angles). The trunk line is drawn
// straight up from the hip or down from the shoulder: a body is wider at the shoulders, which adds some degrees
function seen(f) {
  const j = placed(f), w = []
  for (const [s, o] of [['l', 0], ['r', 1]]) for (const [k, i] of [['Shoulder', 11], ['Elbow', 13], ['Wrist', 15], ['Hip', 23], ['Knee', 25], ['Ankle', 27], ['Heel', 29], ['Toe', 31]]) { const v = j[s + k]; w[i + o] = { x: v.x, y: -v.y, z: -v.z } }
  return w
}
const shown = (demo, id, side, t) => {
  const w = seen(demo.at(t)), o = side === 'left' ? 0 : 1, ids = EXERCISES[id].landmarks[side], sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), mid = (i) => ({ x: (w[i].x + w[i + 1].x) / 2, y: (w[i].y + w[i + 1].y) / 2, z: (w[i].z + w[i + 1].z) / 2 }), up = sub(mid(11), mid(23))
  if (ids[0] === 23 + o && ids[1] === 11 + o) w[23 + o] = sub(w[11 + o], up)
  else if (ids[0] === 11 + o && ids[1] === 23 + o) w[11 + o] = { x: w[23 + o].x + up.x, y: w[23 + o].y + up.y, z: w[23 + o].z + up.z }
  return measureAngle(id, side, w)
}
const all = Object.keys(EXERCISES).filter((id) => !id.startsWith('custom:'))

test('there is a demonstration for every exercise in the catalog, and none for an unknown one', () => {
  assert.deepEqual(Object.keys(SCENES).sort(), exercises.map((e) => e.id).sort()); assert.equal(all.length, exercises.length)
  assert.equal(demoOf({ exerciseId: 'something_new', side: 'right', startAngle: 0, targetAngle: 90 }), null)
  for (const bad of [{ startAngle: '' }, { targetAngle: null }, { startAngle: 30, targetAngle: 30 }]) assert.equal(demoOf(planOf(exercises[0], bad)), null)
})
for (const e of exercises) test(`${e.id}: starts and ends at the angles of the plan, on the side of the plan`, () => {
  const { start, target, permitted_min: lo, permitted_max: hi } = e.recommended_angles_deg
  // the plan as suggested, a smaller and a larger one, and one written the other way round
  for (const [a, b] of [[start, target], [start, Math.round(start + (target - start) * 0.6)], [Math.max(lo, start - 5), Math.min(hi, target + 10)], [target, start]]) for (const side of ['right', 'left']) {
    if (Math.abs(a - b) < 5) continue
    const demo = demoOf(planOf(e, { startAngle: a, targetAngle: b, side }))
    near(shown(demo, e.id, side, 0), a, 4, `${side} start ${a}-${b}`); near(shown(demo, e.id, side, demo.peak), b, 4, `${side} target ${a}-${b}`)
  }
})
test('no joint is bent further than the figure can, no jump between two pictures, and nothing sinks into the floor', () => {
  for (const e of exercises) for (const side of ['right', 'left', 'both']) for (const rhythm of side === 'both' ? [undefined, 'alternating'] : [undefined]) {
    const demo = demoOf(planOf(e, { side, rhythm })), n = Math.ceil(demo.total * 30); let before = null
    for (let i = 0; i <= n; i++) {
      const f = demo.at((demo.total * i) / n), j = placed(f)
      for (const [k, v] of Object.entries(f.pose)) { assert.ok(Number.isFinite(v), `${e.id} ${k}`); const [lo, hi] = LIMITS[k.startsWith('trunk') ? k : k.slice(1)]; assert.ok(v >= lo - 2 && v <= hi + 2, `${e.id} ${k} ${v}`) }
      for (const [k, v] of Object.entries(j)) { assert.ok(v.y > -5, `${e.id} ${side} ${k} is ${v.y.toFixed(1)} high at ${i}/${n}`); if (before) assert.ok(v.distanceTo(before[k]) < 16, `${e.id} ${side} ${k} jumps ${v.distanceTo(before[k]).toFixed(1)}`) }
      before = j
    }
  }
})
test('what should stay still stays still: feet in squats, hands on the wall, shoulders in the bridge, the leg that carries', () => {
  const still = (id, keys, reach, more) => {
    const demo = demoOf(planOf(exercises.find((e) => e.id === id), more)), a = placed(demo.at(0))
    for (let t = 0; t < demo.total; t += 0.1) { const b = placed(demo.at(t)); for (const k of keys) assert.ok(a[k].distanceTo(b[k]) < reach, `${id} ${k} moves ${a[k].distanceTo(b[k]).toFixed(1)}`) }
  }
  const feet = ['rHeel', 'rToe', 'lHeel', 'lToe']
  for (const id of ['mini_squat', 'sit_to_stand', 'wall_squat']) still(id, feet, 5)
  still('wall_push_up', [...feet, 'rWrist', 'lWrist'], 2); still('glute_bridge', [...feet, 'rShoulder', 'lShoulder'], 6)
  for (const id of ['standing_hip_flexion', 'standing_hip_extension', 'standing_hip_abduction', 'standing_knee_flexion']) still(id, ['lHeel', 'lToe', 'lWrist', 'lHip', 'rHip'], 2)
  for (const id of ['seated_knee_extension', 'seated_marching']) still(id, ['lHeel', 'lKnee', 'lHip', 'rHip'], 1)
  still('prone_knee_flexion', ['rKnee', 'lAnkle'], 1); still('short_arc_quad', ['rKnee', 'lHeel'], 1)
})
test('both sides: together they move at once, in turns one after the other, and legs that must carry always take turns', () => {
  const e = (id) => exercises.find((x) => x.id === id), bend = (d, t, k) => d.at(t).pose[k]
  const together = demoOf(planOf(e('standing_bicep_curl'), { side: 'both' })); near(bend(together, together.peak, 'rElbow'), 130, 1, 'right'); near(bend(together, together.peak, 'lElbow'), 130, 1, 'left')
  const turns = demoOf(planOf(e('standing_bicep_curl'), { side: 'both', rhythm: 'alternating' })), second = turns.peak + turns.total / 2
  near(bend(turns, turns.peak, 'rElbow'), 130, 1, 'first right'); assert.ok(bend(turns, turns.peak, 'lElbow') < 30); near(bend(turns, second, 'lElbow'), 130, 1, 'then left'); assert.ok(bend(turns, second, 'rElbow') < 30)
  const march = demoOf(planOf(e('seated_marching'), { side: 'both' })); assert.ok(bend(march, march.peak, 'lHip') < 95 && bend(march, march.peak, 'rHip') > 105)
})

const jack = { view: 'front', side: 'r', frames: [{ rShoulderAbd: 12, lShoulderAbd: 12, rHipAbd: 4, lHipAbd: 4 }, { rShoulderAbd: 150, lShoulderAbd: 150, rHipAbd: 24, lHipAbd: 24 }], times: { move: [0, 0.5], hold: [0, 0], back: 0.5 } }
test('a recorded exercise: jumping jacks move arms and legs of both sides, in their own time', () => {
  const entry = { id: 'custom:1', movement: 'shoulder_elevation', side: 'both', position: 'standing', pose: jack }, demo = demoOf({ exerciseId: 'custom:1', side: 'both', startAngle: 12, targetAngle: 150 }, entry)
  const p = demo.at(demo.peak).pose; for (const [k, v] of Object.entries({ rShoulderAbd: 150, lShoulderAbd: 150, rHipAbd: 24, lHipAbd: 24 })) near(p[k], v, 1, k)
  near(demo.total, 1.7, 0.01, 'seconds'); assert.equal(demo.note, null)
})
test('a recorded exercise follows the side and the target of the plan, and says when it cannot', () => {
  const pose = { view: 'side', side: 'r', frames: [{ rElbow: 10 }, { rElbow: 120 }] }, entry = { id: 'custom:2', movement: 'elbow_flexion', side: 'right', position: 'standing', pose }, plan = { exerciseId: 'custom:2', side: 'left', startAngle: 10, targetAngle: 80 }
  registerCustomExercises([entry])
  const demo = demoOf(plan, entry); near(demo.at(demo.peak).pose.lElbow, 80, 2, 'left target'); near(demo.at(demo.peak).pose.rElbow, 0, 0, 'right stays'); near(shown(demo, 'custom:2', 'left', demo.peak), 80, 3, 'as measured')
  assert.equal(demoOf({ ...plan, startAngle: 80, targetAngle: 10 }, entry).note, 'recorded') // the other direction: only the recording can be shown
  const both = demoOf({ ...plan, side: 'both' }, entry); near(both.at(both.peak).pose.rElbow, 80, 2, 'right'); near(both.at(both.peak).pose.lElbow, 80, 2, 'left')
  const turns = demoOf({ ...plan, side: 'both', rhythm: 'alternating' }, entry); let r = 0, l = 0, at = 0
  for (let t = 0; t < turns.total; t += 0.05) { const p = turns.at(t).pose; r = Math.max(r, p.rElbow); l = Math.max(l, p.lElbow); at = Math.max(at, Math.min(p.rElbow, p.lElbow)) } near(r, 80, 2, 'right turn'); near(l, 80, 2, 'left turn'); assert.ok(at < 12)
})
test('lying down is shown lying when possible, otherwise upright with a note; an unclear movement is not shown', () => {
  const lift = { id: 'custom:3', movement: 'hip_flexion_extension', side: 'right', position: 'lying_back', pose: { view: 'side', side: 'r', frames: [{ rHip: 5 }, { rHip: 60 }] } }, plan = { exerciseId: 'custom:3', side: 'right', startAngle: 5, targetAngle: 60 }
  assert.deepEqual(demoOf(plan, lift).at(0).lay, [-90, 0]); assert.equal(demoOf(plan, lift).note, null)
  const knee = { ...lift, movement: 'knee_flexion', pose: { view: 'side', side: 'r', frames: [{ rKnee: 5 }, { rKnee: 90 }] } }; assert.equal(demoOf({ ...plan, targetAngle: 90 }, knee).note, 'upright')
  const old = { id: 'custom:4', position: 'standing', side: 'right', pose: null }
  assert.equal(demoOf(plan, { ...old, movement: 'shoulder_elevation' }), null); assert.equal(demoOf(plan, { ...old, movement: 'hip_flexion_extension' }), null); assert.ok(demoOf(plan, { ...old, movement: 'knee_flexion' }))
  assert.equal(demoOf(plan, undefined), null)
})
test('the mannequin holds as long as the plan says', () => {
  const e = exercises.find((x) => x.id === 'supine_straight_leg_raise'), d = demoOf(planOf(e, { recognition: { holdSec: 3 } })), v = (t) => d.at(t).pose.rHip
  near(v(d.peak), 45, 0.1, 'peak'); near(v(d.peak + 2.9), 45, 0.1, 'still up'); assert.ok(v(d.peak + 4) < 40); assert.ok(new Vector3().length() === 0)
})
test('made for one side, both sides or in turns, and assigned any other way: the figure moves the sides of the plan', () => {
  const made = { right: [{}, { rElbow: 120 }], left: [{}, { lElbow: 120 }], both: [{}, { rElbow: 120, lElbow: 120 }], turns: [{}, { rElbow: 120 }, {}, { lElbow: 120 }] }
  for (const [how, frames] of Object.entries(made)) for (const [side, rhythm] of [['right'], ['left'], ['both'], ['both', 'alternating']]) for (const target of [120, 70]) {
    const entry = { id: 'custom:5', movement: 'elbow_flexion', side: how === 'turns' ? 'both' : how, position: 'standing', pose: { view: 'side', side: how === 'left' ? 'l' : 'r', frames } }
    const d = demoOf({ exerciseId: 'custom:5', side, rhythm, startAngle: 0, targetAngle: target }, entry); let r = 0, l = 0, at = 0
    for (let t = 0; t < d.total; t += 0.02) { const p = d.at(t).pose; r = Math.max(r, p.rElbow); l = Math.max(l, p.lElbow); at = Math.max(at, Math.min(p.rElbow, p.lElbow)) }
    const m = `${how} assigned ${side} ${rhythm ?? ''} ${target}`; near(r, side === 'left' ? 0 : target, 3, m + ' right'); near(l, side === 'right' ? 0 : target, 3, m + ' left'); near(at, side === 'both' && !rhythm ? target : 0, 3, m + ' at once')
  }
})
