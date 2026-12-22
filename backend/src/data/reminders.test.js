import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GENERIC_TEXT, dueEvents, inQuietHours, isPushEndpoint, payloadFor, pushConfigured } from './reminders.js'

const reminders = { enabled: true, time: '18:00', timeZone: 'Asia/Beirut' }
const due = { today: { state: 'due', date: '2026-12-16' }, week: { mode: 'days' }, reply: null }
const events = (iso, over = {}, state = due, role = 'patient') => dueEvents({ role, reminders: { ...reminders, ...over }, state, now: new Date(iso) }).map((e) => e.event)
const SIX = '2026-12-16T16:05:00Z' // 18:05 in Beirut

test('one routine reminder, around the chosen time only', () => {
  assert.deepEqual(events(SIX), ['routine'])
  assert.deepEqual(events('2026-12-16T15:55:00Z'), [])
  assert.deepEqual(events('2026-12-16T18:10:00Z'), []) // 20:10: too late, so no burst after an outage
  assert.deepEqual(events('2026-12-16T18:10:00Z', { followUp: true }), ['routine-followup'])
})

test('nothing after a stop, a pause, a finished or started routine, a rest day, or without fixed days', () => {
  for (const state of ['stopped', 'paused', 'complete', 'interrupted', 'rest', 'noPlan', 'ended', 'unscheduled']) {
    assert.deepEqual(events(SIX, {}, { ...due, today: { ...due.today, state } }), [], state)
  }
  assert.deepEqual(events(SIX, {}, { ...due, week: { mode: 'weekly' } }), [])
  assert.deepEqual(events(SIX, {}, {}), []) // disconnected
})

test('off, muted, paused until a date, quiet hours, and the person’s own time zone', () => {
  assert.deepEqual(events(SIX, { enabled: false }), [])
  assert.deepEqual(events(SIX, { routines: false }), [])
  assert.deepEqual(events(SIX, { pausedUntil: '2026-12-17' }), [])
  assert.deepEqual(events(SIX, { pausedUntil: '2026-12-16' }), ['routine'])
  assert.deepEqual(events(SIX, { quietFrom: '17:00', quietTo: '19:00' }), [])
  assert.deepEqual(events(SIX, { timeZone: 'Europe/Paris' }), []) // 17:05 there
  assert.deepEqual(events('2026-12-16T17:05:00Z', { timeZone: 'Europe/Paris' }), ['routine'])
  assert.equal(inQuietHours(30, '21:00', '08:00'), true)
  assert.equal(inQuietHours(600, '21:00', '08:00'), false)
})

test('a snooze replaces the reminder of that day', () => {
  const snoozedUntil = '2026-12-16T17:30:00Z'
  assert.deepEqual(events(SIX, { snoozedUntil }), [])
  assert.deepEqual(events('2026-12-16T17:31:00Z', { snoozedUntil }), ['routine-snoozed'])
  assert.deepEqual(events('2026-12-16T16:05:00Z', { snoozedUntil: '2026-12-15T17:30:00Z' }), ['routine'])
})

test('replies wait for quiet hours to end and expire after a day', () => {
  const state = { ...due, today: { state: 'rest' }, reply: { id: 'm1', at: '2026-12-16T20:00:00Z' } }
  assert.deepEqual(events('2026-12-16T20:01:00Z', {}, state), []) // 22:01
  assert.deepEqual(events('2026-12-17T06:30:00Z', {}, state), ['reply'])
  assert.deepEqual(events('2026-12-17T21:30:00Z', { quietFrom: '00:00', quietTo: '00:00' }, state), [])
})

test('physio digest: opt-in, workdays, only when something waits', () => {
  assert.deepEqual(events(SIX, { digest: true }, { review: 2 }, 'physio'), ['digest'])
  assert.deepEqual(events(SIX, { digest: true }, { review: 0 }, 'physio'), [])
  assert.deepEqual(events(SIX, {}, { review: 2 }, 'physio'), [])
  assert.deepEqual(events('2026-12-19T16:05:00Z', { digest: true }, { review: 2 }, 'physio'), []) // Saturday
})

test('the lock screen text says nothing about health, people or exercises', () => {
  for (const lang of Object.keys(GENERIC_TEXT)) {
    const p = JSON.parse(payloadFor(lang, 'routine-followup'))
    assert.deepEqual(Object.keys(p).sort(), ['body', 'tag', 'title', 'url'])
    assert.equal(p.body, GENERIC_TEXT[lang])
    assert.equal(p.url, '/?from=reminder')
  }
  assert.equal(Object.keys(GENERIC_TEXT).length, 8)
})

test('only real push services are ever called', () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) assert.equal(isPushEndpoint(ok), true, ok)
  for (const bad of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://169.254.169.254/latest', 'https://fcm.googleapis.com.evil.test/x', 'https://fcm.googleapis.com:8443/x', 'x', undefined]) assert.equal(isPushEndpoint(bad), false, String(bad))
  assert.equal(pushConfigured({}), false)
})
