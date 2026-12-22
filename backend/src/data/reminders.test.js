// Reminder rules with a fixed clock; nothing is sent. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dueFor, inQuietHours, itemsFor, parsePrefs } from './reminders.js'
import { payloadFor, pushPublicKey, validSubscription } from '../config/push.js'

const TZ = 'Asia/Beirut'
const program = { version: 1, effectiveFrom: '2026-12-14', timeZone: TZ, schedule: { type: 'days', days: [1, 3, 5] }, exercises: [{ exerciseId: 'a', side: 'left', reps: 10 }] }
const state = (o = {}, prefs = {}) => ({
  user: { _id: 'u1', role: 'patient', physio: 'p1', planSeen: 1, reminders: { push: true, ...prefs } },
  programs: [program], pauses: [], sessions: [], skips: [], unread: [], ...o,
})
const WED = (t) => new Date(`2026-12-16T${t}:00+02:00`)
const kinds = (s, now) => dueFor(s, now).map((d) => d.kind)
const session = (o) => ({ exerciseId: 'a', side: 'left', totalReps: 10, goodReps: 9, occurrence: '2026-12-16', performedAt: '2026-12-16T10:00:00Z', ...o })

test('one routine reminder at the chosen time on a planned day', () => {
  assert.deepEqual(kinds(state(), WED('16:59')), [])
  assert.deepEqual(kinds(state(), WED('17:00')), ['routine'])
  assert.equal(dueFor(state(), WED('17:05'))[0].key, dueFor(state(), WED('19:50'))[0].key) // the same reminder, so sent once
  assert.deepEqual(kinds(state(), WED('20:01')), []) // too late to be useful: no burst after an outage
})
test('nothing on a rest day, during a break, or after finishing, starting, stopping or skipping', () => {
  assert.deepEqual(kinds(state(), new Date('2026-12-17T17:10:00+02:00')), [])
  assert.deepEqual(kinds(state({ pauses: [{ from: '2026-12-15', until: null }] }), WED('17:10')), [])
  for (const s of [session(), session({ totalReps: 3 }), session({ totalReps: 0, endReason: 'stopped' })]) {
    assert.deepEqual(kinds(state({ sessions: [s] }), WED('17:10')), [])
  }
  assert.deepEqual(kinds(state({ skips: [{ date: '2026-12-16' }] }), WED('17:10')), [])
})
test('nothing after disconnecting, switching off, or while reminders are paused', () => {
  const gone = state(); gone.user.physio = null
  assert.deepEqual(kinds(gone, WED('17:10')), [])
  assert.deepEqual(kinds(state({}, { push: false }), WED('17:10')), [])
  assert.deepEqual(kinds(state({}, { routine: false }), WED('17:10')), [])
  assert.deepEqual(kinds(state({}, { pausedUntil: '2026-12-16' }), WED('17:10')), [])
  assert.deepEqual(kinds(state({}, { pausedUntil: '2026-12-15' }), WED('17:10')), ['routine'])
})
test('quiet hours, also over midnight', () => {
  assert.equal(inQuietHours('23:00', '21:00', '08:00'), true)
  assert.equal(inQuietHours('07:59', '21:00', '08:00'), true)
  assert.equal(inQuietHours('08:00', '21:00', '08:00'), false)
  assert.deepEqual(kinds(state({}, { time: '22:00' }), WED('22:05')), [])
})
test('a snooze replaces the reminder; a second one only when asked for', () => {
  const snoozed = state({}, { snoozeUntil: WED('18:30') })
  assert.deepEqual(kinds(snoozed, WED('17:30')), [])
  assert.match(dueFor(snoozed, WED('18:31'))[0].key, /snoozed/)
  assert.equal(dueFor(state(), WED('19:10'))[0].key, dueFor(state(), WED('17:10'))[0].key)
  assert.notEqual(dueFor(state({}, { followUp: true }), WED('19:10'))[0].key, dueFor(state({}, { followUp: true }), WED('17:10'))[0].key)
})
test('the time follows the person’s time zone', () => {
  const paris = state({}, { timeZone: 'Europe/Paris' })
  assert.deepEqual(kinds(paris, WED('17:10')), [])
  assert.deepEqual(kinds(paris, WED('18:10')), ['routine']) // 17:10 in Paris
})
test('replies once a day; recap on its own; digest for physios on workdays', () => {
  const unread = [{ _id: 'm1', sentAt: WED('09:00') }]
  assert.deepEqual(kinds(state({ unread }), WED('10:00')), ['reply'])
  const mon = new Date('2026-12-21T17:10:00+02:00')
  assert.deepEqual(kinds(state(), mon), ['routine'])
  assert.ok(itemsFor(state(), mon).some((i) => i.kind === 'recap' && i.goal === 3))
  const physio = { user: { _id: 'p', role: 'physio', reminders: { push: true, timeZone: TZ } }, programs: [], reviews: 4 }
  assert.deepEqual(kinds(physio, WED('08:35')), ['digest'])
  assert.deepEqual(kinds(physio, new Date('2026-12-19T08:35:00+02:00')), []) // Saturday
})
test('settings are checked', () => {
  assert.ok(parsePrefs({ time: '25:00' }).error)
  assert.ok(parsePrefs({ timeZone: 'Nowhere/City' }).error)
  assert.ok(parsePrefs({ snoozeMinutes: 7 }).error)
  assert.deepEqual(parsePrefs({ push: true, unknown: 1 }).set, { push: true })
})
test('lock-screen text is neutral and push is off without keys', () => {
  for (const l of ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr']) assert.match(payloadFor(l).body, /RehabVision/)
  assert.deepEqual(Object.keys(payloadFor('en')).sort(), ['body', 'lang', 'title', 'url'])
  assert.equal(pushPublicKey({}), null)
})
test('only real push services are accepted', () => {
  const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) }
  assert.equal(validSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys }), true)
  assert.equal(validSubscription({ endpoint: 'https://web.push.apple.com/abc', keys }), true)
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://169.254.169.254/x', 'https://evil.test/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.test/x', 'https://fcm.googleapis.com:8443/x']) {
    assert.equal(validSubscription({ endpoint, keys }), false, endpoint)
  }
})
