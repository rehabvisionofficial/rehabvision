import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cameraProblem, initialFlow, outcomeOf, setFlow } from './setFlow.js'

const play = (state, ...events) => events.flat().reduce((s, e) => setFlow(s, typeof e === 'string' ? { type: e } : e), state)
const seen = { type: 'tracking', on: true }
const lost = { type: 'tracking', on: false }
const start = [seen, 'ready', 'tick', 'tick']
const plan = { sets: 2, reps: 3, restSeconds: 5 }

test('nothing counts before "ready" and a steady view', () => {
  assert.equal(play(initialFlow(plan), seen, 'rep', 'tick', 'tick').phase, 'setup')
  assert.equal(play(initialFlow(plan), 'ready', 'tick', 'tick', 'tick').phase, 'steady') // not in view
  assert.equal(play(initialFlow(plan), seen, 'ready', 'tick', lost, seen, 'tick').phase, 'steady') // starts over
  assert.equal(play(initialFlow(plan), start).phase, 'active')
})

test('set, rest, set, done; then no more reps are taken', () => {
  let s = play(initialFlow(plan), start, 'rep', 'rep', 'rep')
  assert.deepEqual([s.phase, s.set, s.reps, s.restLeft], ['rest', 2, 0, 5])
  s = play(s, 'tick', 'tick', 'tick', 'tick', 'tick')
  assert.equal(s.phase, 'steady')
  s = play(s, 'tick', 'tick', 'rep', 'rep', 'rep')
  assert.equal(s.phase, 'done')
  assert.equal(play(s, 'rep', 'ready', 'tick', 'moreRest').phase, 'done')
})

test('after a rest nothing starts by itself out of view or in the background', () => {
  const rest = play(initialFlow(plan), start, 'rep', 'rep', 'rep')
  const five = Array(5).fill('tick')
  assert.equal(play(rest, lost, five, seen, five).phase, 'restOver')
  assert.equal(play(rest, 'hidden', five).phase, 'restOver')
  assert.equal(play(rest, 'hidden', 'ready', 'tick', 'tick').phase, 'active')
})

test('pausing keeps the reps; a hidden page pauses too', () => {
  const s = play(initialFlow(plan), start, 'rep', 'pause', 'rep')
  assert.deepEqual([s.phase, s.reps, s.why], ['paused', 1, 'user'])
  assert.equal(play(s, 'tick', 'tick').phase, 'paused')
  assert.deepEqual([play(s, 'ready', 'tick', 'tick').phase, play(s, 'ready', 'tick', 'tick').reps], ['active', 1])
  assert.equal(play(initialFlow(plan), start, 'hidden').why, 'hidden')
})

test('more rest, and an older plan with one set', () => {
  const rest = play(initialFlow(plan), start, 'rep', 'rep', 'rep')
  assert.equal(play(rest, 'moreRest').restLeft, 35)
  assert.equal(play(initialFlow({ reps: 1 }), start, 'rep').phase, 'done')
})

test('what a stop is recorded as', () => {
  assert.equal(outcomeOf('pain', 0), 'stopped')
  assert.equal(outcomeOf('time', 4), 'partial')
  assert.equal(outcomeOf('camera', 0), null)
  assert.equal(outcomeOf('other', 0), 'stopped')
})

test('camera problems are told apart', () => {
  const env = { navigator: { mediaDevices: { getUserMedia() {} } }, isSecureContext: true }
  const kind = (name) => cameraProblem({ name }, env)
  assert.deepEqual(['NotAllowedError', 'NotFoundError', 'NotReadableError', 'Weird'].map(kind), ['denied', 'missing', 'busy', 'unknown'])
  assert.equal(cameraProblem({}, { navigator: {}, isSecureContext: true }), 'unsupported')
  assert.equal(cameraProblem({}, { navigator: {}, isSecureContext: false }), 'insecure')
})
