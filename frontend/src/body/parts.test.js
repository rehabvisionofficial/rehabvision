// Several joints as one exercise: from the figure's positions, from a demonstration, and back to the figure.
//   node --test src/body/parts.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { START, fromRecording, newMotion, poseAt, timing, toRecording } from './motion.js'
import { demoMotion, fromDemonstration, motionOf, partsFor, proposeParts } from './parts.js'
import { checkMotion } from '../shared/motion.js'
import { MOVEMENTS } from '../pose/angles.js'
import { analyze } from '../demonstrate/analyze.js'
import { sample } from '../demonstrate/samples.js'

const isMovement = (m) => Object.hasOwn(MOVEMENTS, m)
const rec = (...poses) => ({ view: 'front', side: 'r', frames: poses.map((p) => ({ ...START, ...p })) })
const JACK = rec({}, { rShoulderAbd: 155, lShoulderAbd: 155, rHipAbd: 26, lHipAbd: 26 })
const names = (parts) => parts.filter((p) => p.on !== false).map((p) => `${p.side[0]} ${p.movement} ${p.how}`).sort()

test('a posed jumping jack is one movement of four joints on both sides', () => {
  const p = proposeParts(JACK); assert.equal(p.choice, 'both')
  assert.deepEqual(names(p.parts), ['l hip_abduction line', 'l shoulder_elevation line', 'r hip_abduction line', 'r shoulder_elevation line'])
  const motion = motionOf(p.parts, { movement: 'shoulder_elevation', side: 'both', startAngle: 8, endAngle: 155 }); assert.equal(motion.joints.length, 4)
  assert.deepEqual(checkMotion(motion, { movement: 'shoulder_elevation', side: 'both', isMovement }), motion)
})
test('one arm stays an exercise of one joint, stored as before', () => {
  const p = proposeParts(rec({}, { lElbow: 120 })); assert.equal(p.choice, 'left'); assert.equal(motionOf(p.parts, { movement: 'elbow_flexion', side: 'left', startAngle: 0, endAngle: 120 }), null)
})
test('positions in turns are found, and only one turn is stored', () => {
  const p = proposeParts(rec({}, { rHip: 70, rKnee: 75 }, {}, { lHip: 70, lKnee: 75 })), lead = p.parts.find((x) => x.movement === 'knee_flexion')
  assert.equal(p.choice, 'alternating'); assert.equal(p.parts.length, 2)
  const motion = motionOf(p.parts, { movement: 'knee_flexion', side: 'both', rhythm: 'alternating', startAngle: lead.start, endAngle: lead.end })
  assert.equal(motion.rhythm, 'alternating'); assert.ok(checkMotion(motion, { movement: 'knee_flexion', side: 'both', isMovement }))
})
test('the therapist can take a joint out, and change the side', () => {
  const { parts } = proposeParts(JACK), arms = parts.map((p) => ({ ...p, on: p.movement !== 'hip_abduction' }))
  assert.deepEqual(names(motionOf(arms, { movement: 'shoulder_elevation', side: 'both', startAngle: 8, endAngle: 155 })?.joints ?? []), [], 'only the arms are left: the plain two-sided exercise')
  const right = partsFor(parts, 'shoulder_elevation', 'right'); assert.ok(right.every((p) => p.side === 'right')); assert.equal(right.length, 2)
  const cross = proposeParts(rec({}, { rShoulder: 130, lHip: -32 })).parts, left = partsFor(cross, 'shoulder_elevation', 'left')
  assert.deepEqual(names(left), ['l shoulder_elevation line', 'r hip_flexion_extension line'], 'other arm, other leg')
  assert.equal(partsFor(right, 'shoulder_elevation', 'both').length, 4)
})
for (const [name, choice, joints] of [['curl', 'right', 1], ['jack', 'both', 4], ['press', 'both', 4], ['march', 'alternating', 2]]) test(`the demonstration "${name}" becomes an exercise the server accepts`, () => {
  const r = analyze(sample(name)), t = { name: r.name, motion: r.motion, observed: { movement: r.main.movement, side: r.main.side, choice: r.alternates ? 'alternating' : r.side, parts: r.joints } }, d = fromDemonstration(t)
  assert.equal(d.side === 'both' ? d.rhythm ?? 'both' : d.side, choice); assert.equal(Number(d.endAngle), r.angles.end)
  const motion = motionOf(d.parts, { ...d, startAngle: Number(d.startAngle), endAngle: Number(d.endAngle) })
  if (joints === 1) assert.equal(motion, null); else { assert.equal(motion.joints.length, joints); assert.ok(checkMotion(motion, { movement: d.movement, side: d.side, isMovement })) }
  assert.deepEqual(fromRecording(d.recording).keys.map((k) => k.move), r.motion.keys.map((k) => k.move), 'the speed is kept')
  const changed = fromDemonstration({ ...t, observed: { ...t.observed, parts: null } }); assert.equal(changed.side, d.side, 'also when read from the figure')
})
test('speed and pauses survive saving; an exercise without them plays as before', () => {
  const m = newMotion(), slow = { ...m, back: 2.5, keys: [m.keys[0], { ...m.keys[1], move: 0.5, hold: 3 }] }
  assert.deepEqual(toRecording(slow).times, { move: [0, 0.5], hold: [0, 3], back: 2.5 }); assert.equal(timing(fromRecording(toRecording(slow))).total, 6); assert.ok(!('times' in toRecording(m)))
})
test('the figure shows the assigned side, both sides, or turns', () => {
  const pose = rec({}, { rElbow: 120 }), plan = (o) => ({ exerciseId: 'custom:x', startAngle: 0, targetAngle: 120, ...o }), peak = (m) => m.keys.map((k) => [k.pose.rElbow, k.pose.lElbow])
  assert.deepEqual(peak(demoMotion(plan({ side: 'right' }), { pose })), [[0, 0], [120, 0]]); assert.deepEqual(peak(demoMotion(plan({ side: 'left' }), { pose })), [[0, 0], [0, 120]])
  assert.deepEqual(peak(demoMotion(plan({ side: 'both' }), { pose })), [[0, 0], [120, 120]])
  assert.deepEqual(peak(demoMotion(plan({ side: 'both', rhythm: 'alternating' }), { pose })), [[0, 0], [120, 0], [0, 0], [0, 120]])
  const both = rec({}, { rElbow: 120, lElbow: 120 }); assert.deepEqual(peak(demoMotion(plan({ side: 'left' }), { pose: both })), [[0, 0], [0, 120]])
  assert.deepEqual(peak(demoMotion(plan({ side: 'both', rhythm: 'alternating' }), { pose: both })), [[0, 0], [120, 0], [0, 0], [0, 120]])
  const turns = rec({}, { rElbow: 120 }, {}, { lElbow: 120 }); assert.deepEqual(peak(demoMotion(plan({ side: 'left' }), { pose: turns })), [[0, 0], [0, 120]]); assert.deepEqual(peak(demoMotion(plan({ side: 'both' }), { pose: turns })), [[0, 0], [120, 120]])
  const own = demoMotion({ exerciseId: 'standing_shoulder_abduction', side: 'both', startAngle: 0, targetAngle: 90 }, {}); assert.equal(poseAt(own, own.keys[1].move).lShoulderAbd, 90)
  assert.equal(demoMotion({ exerciseId: 'nothing', side: 'left' }, {}), null)
})
