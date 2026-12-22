import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guideState } from './guide.js'
import { CARE } from '../i18n/care.js'

const now = Date.parse('2026-12-16T16:00:00Z')
const g = (state, over = {}, today = {}) => guideState({ connected: true, today: { state, ...today }, unread: 0, newPlan: false, lastActivity: '2026-12-15T00:00:00Z', known: true, now, ...over })

test('each situation has its own message and action', () => {
  assert.equal(guideState({ connected: false, today: { state: 'noPlan' } }).action, 'invite')
  const seen = { noPlan: 'team', unscheduled: 'exercises', due: 'start', interrupted: 'resume', stopped: 'summary', complete: 'summary', goalMet: 'summary', rest: 'week', paused: 'week', notStarted: 'week', ended: 'week' }
  for (const [state, action] of Object.entries(seen)) assert.equal(g(state).action, action, state)
  assert.equal(g('due', { unread: 1 }).key, 'reply')
  assert.equal(g('due', { lastActivity: '2026-11-01T00:00:00Z' }).key, 'gap')
  assert.equal(g('due', { lastActivity: '2026-11-01T00:00:00Z', known: false }).key, 'due')
})

test('after a stop or strong pain, finishing or a rest day, nothing asks for exercise', () => {
  for (const state of ['stopped', 'complete', 'goalMet', 'rest', 'paused', 'ended', 'notStarted']) assert.ok(!['start', 'resume'].includes(g(state).action), state)
  for (const state of ['due', 'interrupted']) assert.equal(g(state, {}, { highPain: true }).key, 'stopped')
})

test('every message exists in both tones', () => {
  const keys = ['connect', 'reply', 'noPlan', 'newPlan', 'stopped', 'paused', 'notStarted', 'ended', 'goalMet', 'skipped', 'complete', 'rest', 'interrupted', 'gap', 'due', 'unscheduled']
  for (const lang of Object.keys(CARE)) for (const k of keys) assert.ok(CARE[lang].care.guide[k], `${lang}.${k}`)
})
