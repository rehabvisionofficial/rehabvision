import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeFollower, makeNumber, makeSteadier, MODES } from './smoothing.js'

const run = (mode, target, hz, ms) => { const f = makeFollower(mode); const out = []; for (let t = 0; t <= ms; t += 1000 / hz) out.push(f(target(t), t)); return out }

test('the first value is shown as it is, and a held value is reached', () => {
  for (const mode of Object.values(MODES)) {
    const out = run(mode, (t) => (t < 100 ? 10 : 40), 60, 1500)
    assert.equal(out[0], 10)
    assert.ok(Math.abs(out.at(-1) - 40) < 0.05)
  }
})

test('no overshoot: never past the newest value, after a jump or after a movement that stops', () => {
  for (const mode of Object.values(MODES)) {
    for (const target of [(t) => (t < 100 ? 10 : 40), (t) => Math.min(100, 10 + t * 0.15)]) {
      const out = run(mode, target, 60, 2000)
      out.forEach((x, i) => { assert.ok(x <= target((i * 1000) / 60) + 1e-9); if (i) assert.ok(x >= out[i - 1] - 1e-9) })
    }
  }
})

test('always between what was shown and the newest measured angle, also when it turns round', () => {
  for (const mode of Object.values(MODES)) {
    const f = makeFollower(mode)
    let shown = f(40, 0)
    for (let i = 1; i < 600; i++) {
      const target = 40 + 35 * Math.sin(i / 9) + (i % 7) - (i % 50 > 25 ? 20 : 0)
      const next = f(target, i * 16)
      assert.ok(next >= Math.min(shown, target) - 1e-9 && next <= Math.max(shown, target) + 1e-9)
      shown = next
    }
  }
})

test('looks the same at 60 and 120 updates a second', () => {
  const target = (t) => 60 + 40 * Math.sin(t / 400)
  const a = run(MODES.balanced, target, 60, 2000), b = run(MODES.balanced, target, 120, 2000)
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i * 2]) < 1.5))
})

test('a long pause of the page does not throw it off', () => {
  const f = makeFollower()
  f(10, 0)
  const x = f(90, 60000)
  assert.ok(x > 10 && x < 90)
})

test('the number does not flicker around a half, but follows a real change', () => {
  const n = makeNumber()
  assert.equal(n(41.4), 41)
  assert.deepEqual([41.55, 41.45, 41.6, 41.5].map(n), [41, 41, 41, 41])
  assert.equal(n(41.8), 42)
  assert.equal(n(75.2), 75)
})

const body = (dx = 0) => [{ x: 0.5 + dx, y: 0.5, z: 0.1, visibility: 0.9 }, { x: 0.2, y: 0.2, z: 0, visibility: 0.3 }]

test('the skeleton: a tremble is softened, a movement is followed closely', () => {
  const s = makeSteadier()
  s(body(), 0)
  const trembled = s(body(0.001), 33)[0].x - 0.5
  assert.ok(trembled > 0 && trembled < 0.0006)
  assert.ok(Math.abs(s(body(0.05), 66)[0].x - 0.55) < 1e-6)
})

test('the skeleton: visibility and depth pass through; it starts fresh after a gap or a lost person', () => {
  const s = makeSteadier()
  s(body(), 0)
  const [p, q] = s(body(0.001), 33)
  assert.deepEqual([p.z, p.visibility, q.visibility], [0.1, 0.9, 0.3])
  assert.deepEqual(s(body(0.002), 900), body(0.002))
  s(null, 930)
  assert.deepEqual(s(body(0.003), 960), body(0.003))
})

test('the measured points are never changed', () => {
  const s = makeSteadier(), a = body(), b = body(0.001)
  const before = structuredClone([a, b])
  s(a, 0); s(b, 33)
  assert.deepEqual([a, b], before)
})
