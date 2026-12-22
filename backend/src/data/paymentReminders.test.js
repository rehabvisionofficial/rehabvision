// "Your payment is due" reminders: who gets one, when, and only once.
// Run: cd backend && node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { needsDueReminder, dueReminderEmail, sendDueReminders, REMIND_DAYS } from './paymentReminders.js'
import { composeBillingEmail } from '../config/billingMail.js'
import { BILLING_EMAIL_LANGS } from '../config/billingEmailText.js'

const DAY = 24 * 3600 * 1000
const now = new Date('2026-12-09T10:00:00Z')
const inDays = (n) => new Date(now.getTime() + n * DAY)

const physio = (over = {}) => ({
  _id: over._id ?? 'p1',
  role: 'physio',
  name: 'Rita',
  email: 'rita@example.com',
  lang: 'en',
  region: 'beirut',
  createdAt: inDays(-200),
  verification: { status: 'approved', verifiedUntil: inDays(300) },
  ...over,
  billing: { plan: 'starter', paidUntil: inDays(2.5), ...over.billing },
})

test('reminded 2–3 days before the paid time ends', () => {
  assert.equal(needsDueReminder(physio({ billing: { paidUntil: inDays(3) } }), now), true)
  assert.equal(needsDueReminder(physio({ billing: { paidUntil: inDays(2) } }), now), true)
  // a check that ran late (server asleep) still reminds before the due day
  assert.equal(needsDueReminder(physio({ billing: { paidUntil: inDays(0.5) } }), now), true)
})

test('not too early, and not once the due day has passed', () => {
  assert.equal(needsDueReminder(physio({ billing: { paidUntil: inDays(REMIND_DAYS + 0.1) } }), now), false)
  assert.equal(needsDueReminder(physio({ billing: { paidUntil: inDays(10) } }), now), false)
  assert.equal(needsDueReminder(physio({ billing: { paidUntil: inDays(-1) } }), now), false)
})

test('only once per paid-until date; paying again arms the next reminder', () => {
  const until = inDays(2)
  assert.equal(needsDueReminder(physio({ billing: { paidUntil: until, dueReminderFor: until } }), now), false)
  assert.equal(needsDueReminder(physio({ billing: { paidUntil: until, dueReminderFor: inDays(-28) } }), now), true)
})

test('someone who never paid has no due date to be reminded of', () => {
  assert.equal(needsDueReminder(physio({ billing: { paidUntil: undefined } }), now), false)
})

test('no reminder for cancelled, banned, unverified physios or patients', () => {
  assert.equal(needsDueReminder(physio({ billing: { cancelledAt: inDays(-5) } }), now), false)
  assert.equal(needsDueReminder(physio({ banned: { at: inDays(-1) } }), now), false)
  assert.equal(needsDueReminder(physio({ verification: { status: 'rejected' } }), now), false)
  assert.equal(needsDueReminder(physio({ verification: undefined }), now), false)
  assert.equal(needsDueReminder(physio({ role: 'patient' }), now), false)
})

test('the email says the date, the price, when it pauses, and links to billing on rehabvision.org', () => {
  const m = dueReminderEmail(physio({ billing: { paidUntil: new Date('2026-12-12T00:00:00Z') } }), now)
  assert.equal(m.to, 'rita@example.com')
  assert.match(m.subject, /payment is due on 12 December 2026/)
  assert.match(m.text, /paid until 12 December 2026/)
  assert.match(m.text, /\$\d+(\.\d\d)? a month/)
  assert.match(m.text, /paid by 19 December 2026/) // 7-day grace before the pause
  assert.match(m.text, /https:\/\/rehabvision\.org\/\?tab=billing/)
  assert.match(m.html, /href="https:\/\/rehabvision\.org\/\?tab=billing"/)
})

test('the reminder exists in every app language', () => {
  const info = { amount: 14, until: inDays(2), pausedFrom: inDays(9) }
  for (const lang of BILLING_EMAIL_LANGS) {
    const m = composeBillingEmail(physio({ lang }), 'paymentDue', info)
    assert.ok(m.subject && m.text && m.html, lang)
    assert.match(m.text, /14/, lang)
    assert.match(m.text, /\?tab=billing/, lang)
  }
})

// A tiny stand-in for the User model: find + updateOne, like MongoDB
function fakeUsers(docs) {
  const same = (a, b) => new Date(a).getTime() === new Date(b).getTime()
  return {
    docs,
    async find() { return docs.map((d) => structuredClone(d)) },
    async updateOne(filter, update) {
      const d = docs.find((x) => x._id === filter._id)
      if (!d) return { modifiedCount: 0 }
      const ne = filter['billing.dueReminderFor']?.$ne
      if (ne && d.billing.dueReminderFor && same(d.billing.dueReminderFor, ne)) return { modifiedCount: 0 }
      if (update.$set) d.billing.dueReminderFor = update.$set['billing.dueReminderFor']
      if (update.$unset) delete d.billing.dueReminderFor
      return { modifiedCount: 1 }
    },
  }
}

test('the job emails each due physio once, even when it runs every hour', async () => {
  const Users = fakeUsers([
    physio({ _id: 'due', email: 'due@example.com' }),
    physio({ _id: 'later', email: 'later@example.com', billing: { paidUntil: inDays(20) } }),
    physio({ _id: 'unverified', email: 'u@example.com', verification: undefined }),
  ])
  const outbox = []
  const send = async (m) => { outbox.push(m) }
  assert.equal(await sendDueReminders({ now, Users, send }), 1)
  assert.equal(await sendDueReminders({ now: new Date(now.getTime() + 3600 * 1000), Users, send }), 0)
  assert.deepEqual(outbox.map((m) => m.to), ['due@example.com'])
})

test('if sending fails, the next run tries again', async () => {
  const Users = fakeUsers([physio({ _id: 'due' })])
  const quiet = console.error
  console.error = () => {}
  try {
    assert.equal(await sendDueReminders({ now, Users, send: async () => { throw new Error('SMTP down') } }), 0)
  } finally {
    console.error = quiet
  }
  assert.equal(Users.docs[0].billing.dueReminderFor, undefined)
  let sent = 0
  assert.equal(await sendDueReminders({ now, Users, send: async () => { sent++ } }), 1)
  assert.equal(sent, 1)
})
