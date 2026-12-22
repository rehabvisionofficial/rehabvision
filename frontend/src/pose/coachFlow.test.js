import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cameraProblem, coachFlow, doneTotal, partsOf, plannedTotal, restLeft, startFlow } from './coachFlow.js'

const run = (s, ...events) => events.reduce((x, e) => coachFlow(x, typeof e === 'string' ? { type: e } : e), s)
const seen = { type: 'seen', seen: true }
const active = (a, already) => run(startFlow(a, already), 'open', seen, 'ready')
const reps = (n) => Array(n).fill('rep')

test('nothing is counted before the patient is seen and says ready', () => {
  let s = run(startFlow({ reps: 3 }), 'rep', 'open', 'rep', 'ready')
  assert.deepEqual([s.phase, s.counted], ['setup', 0])
  s = run(s, seen, 'rep')
  assert.equal(s.counted, 0)
  assert.equal(run(s, 'ready', 'rep').counted, 1)
})

test('sets end in a rest that never ends by itself; the last one ends the exercise', () => {
  let s = run(active({ reps: 2, sets: 2 }), ...reps(2))
  assert.deepEqual([s.phase, s.set, s.inSet], ['rest', 2, 0])
  assert.equal(run(s, 'rep', 'rep').counted, 2) // moving during the rest counts nothing
  s = run(s, 'next', ...reps(5))
  assert.deepEqual([s.phase, s.counted, plannedTotal(s)], ['done', 4, 4]) // never beyond the plan
  assert.equal(run(s, 'stop').phase, 'done')
})

test('pausing and leaving keep the count; after leaving, the camera must see you again', () => {
  let s = run(active({ reps: 5 }), 'rep', 'rep', 'pause', 'rep')
  assert.deepEqual([s.phase, s.counted], ['paused', 2])
  assert.equal(run(s, 'resume').phase, 'active')
  s = run(s, 'away', 'resume', 'ready')
  assert.deepEqual([s.phase, s.counted], ['setup', 2])
  assert.equal(run(s, seen, 'ready', 'rep').counted, 3)
})

test('lost sight is a gap with its length, not a repetition', () => {
  const at = (now, v) => ({ type: 'seen', seen: v, now })
  let s = run(active({ reps: 5 }), at(1000, false), at(1300, true)) // a flicker
  assert.equal(s.gaps, 0)
  s = run(s, at(2000, false), at(5000, true), at(6000, false), { type: 'stop', now: 8000 })
  assert.deepEqual([s.gaps, s.lostMs, s.counted, s.phase], [2, 5000, 0, 'stopped'])
})

test('picking up again continues in the right set', () => {
  const s = active({ reps: 6, sets: 2 }, 8)
  assert.deepEqual([s.set, s.inSet, doneTotal(s)], [2, 2, 8])
  assert.equal(run(s, ...reps(4)).phase, 'done')
  assert.equal(startFlow({ reps: 6 }, 6).before, 0) // already finished: a fresh round
})

test('stopping works from every step; rest time; camera errors and body parts', () => {
  assert.equal(run(startFlow({ reps: 2 }), 'open', 'stop').phase, 'stopped')
  assert.equal(restLeft({ restFrom: 1000 }, 30, 11000), 20)
  assert.equal(restLeft({ restFrom: 1000 }, 30, 99000), 0)
  assert.deepEqual(['NotAllowedError', 'NotFoundError', 'NotReadableError', 'Weird'].map((name) => cameraProblem({ name })), ['denied', 'missing', 'busy', 'unknown'])
  assert.equal(cameraProblem(null, false), 'unsupported')
  assert.deepEqual(partsOf([23, 25, 27]), ['hip', 'knee', 'ankle'])
})
