import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeChain, skeletonPlan, SKELETON } from './skeleton.js'
import { registerCustomExercises } from './angles.js'

// The body lines these tests need, in MediaPipe's format
const LINES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28]].map(([start, end]) => ({ start, end }))
const BODY = Array.from({ length: 33 }, (_, i) => ({ x: (i % 7) / 7, y: i / 33, z: 0, visibility: 0.99 }))
const SIZE = { width: 640, height: 480 }
const plan = (exerciseId, side, points = BODY, size = SIZE) => skeletonPlan(points, activeChain(exerciseId, side), LINES, size)
const lines = (p, role) => p.filter((o) => o.type === 'line' && o.role === role).map((o) => o.ids.join('-')).sort()

test('a curl marks one arm, by anatomical side, and its elbow; the rest stays green', () => {
  for (const [side, arm, elbow] of [['left', ['11-13', '13-15'], 13], ['right', ['12-14', '14-16'], 14]]) {
    const p = plan('standing_bicep_curl', side)
    assert.deepEqual(lines(p, 'active'), arm)
    assert.deepEqual(p.filter((o) => o.role === 'joint').map((o) => o.ids[0]), [elbow])
    assert.equal(lines(p, 'body').length, LINES.length - 2)
    assert.ok(p.every((o) => o.color === (o.role === 'body' ? SKELETON.body : SKELETON.active)))
  }
})

test('both sides: both arms, both elbows', () => {
  const c = activeChain('standing_bicep_curl', 'both')
  assert.deepEqual(c.lines, [[11, 13], [13, 15], [12, 14], [14, 16]])
  assert.deepEqual(c.joints, [13, 14])
})

test('a squat marks hip, knee and ankle of the measured side', () => {
  assert.deepEqual(activeChain('mini_squat', 'right'), { lines: [[24, 26], [26, 28]], joints: [26], points: [24, 26, 28] })
})

test('hip abduction: the other hip is only a reference, never joined to the knee', () => {
  assert.deepEqual(activeChain('standing_hip_abduction', 'left'), { lines: [[11, 23], [23, 25]], joints: [23], points: [11, 23, 25] })
})

test('ankle, heel raise, and an exercise made by a physio', () => {
  registerCustomExercises([{ id: 'custom:sk1', movement: 'ankle_dorsiflexion' }, { id: 'custom:sk2', movement: 'heel_raise' }, { id: 'custom:sk3', movement: 'finger_flexion' }])
  assert.deepEqual(activeChain('custom:sk1', 'left').joints, [27])
  assert.deepEqual(activeChain('custom:sk2', 'right').lines, [[30, 32]])
  const hand = activeChain('custom:sk3', 'left')
  assert.equal(hand.lines.length, 12)
  assert.ok(hand.lines.every(([a, b]) => a === 0 || b === a + 1)) // never from one finger to the next
})

test('unknown exercise or side: all green', () => {
  for (const p of [plan('no_such_exercise', 'left'), plan('mini_squat', undefined)]) {
    assert.equal(p.filter((o) => o.role !== 'body').length, 0)
    assert.equal(lines(p, 'body').length, LINES.length)
  }
})

test('a point that is hardly visible is left out with its lines; nobody gives nothing', () => {
  const points = BODY.map((q, i) => (i === 14 ? { ...q, visibility: 0.2 } : q))
  const p = plan('standing_bicep_curl', 'right', points)
  assert.ok(p.every((o) => !o.ids.includes(14)))
  assert.deepEqual(lines(p, 'active'), [])
  assert.deepEqual(skeletonPlan(undefined, activeChain('mini_squat', 'left'), LINES, SIZE), [])
  assert.deepEqual(skeletonPlan([], activeChain('mini_squat', 'left'), LINES, SIZE), [])
})

test('the hand model gives no visibility: every point is drawn', () => {
  const hand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }))
  assert.equal(skeletonPlan(hand, { lines: [], joints: [], points: [] }, [], { ...SIZE, scored: false }).length, 21)
})

test('points stay on the picture and sizes follow it: wide, tall and large pictures', () => {
  for (const size of [{ width: 480, height: 640 }, { width: 1280, height: 720 }]) {
    const p = plan('mini_squat', 'left', BODY, size)
    const knee = p.find((o) => o.role === 'joint')
    assert.deepEqual(knee.at, { x: BODY[25].x * size.width, y: BODY[25].y * size.height })
    assert.equal(knee.radius / plan('mini_squat', 'left').find((o) => o.role === 'joint').radius, Math.min(size.width, size.height) / 480)
  }
})

test('the working limb is told apart by size and ring, not only by colour', () => {
  const p = plan('mini_squat', 'left')
  const [green, blue] = ['body', 'active'].map((r) => p.find((o) => o.type === 'line' && o.role === r))
  assert.ok(blue.width >= 1.5 * green.width)
  assert.ok(p.find((o) => o.role === 'joint').ring > 0)
})
