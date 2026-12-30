// The patient waitlist through the real API: joining, counting, emailing, leaving.
// Run: npm run test:integration
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { startApi } from './harness.js'

let t, User, admin, leaveToken, log
const printed = []
before(async () => {
  t = await startApi()
  ;({ default: User } = await import('../src/models/User.js'))
  ;({ leaveToken } = await import('../src/data/waitlist.js'))
  const reviewer = await t.person('physio', 'Test Reviewer')
  process.env.ADMIN_EMAILS = reviewer.user.email
  admin = reviewer.api
  log = console.log
  console.log = (...a) => printed.push(a.join(' ')) // emails are printed when no mail account is set
})
after(async () => { console.log = log; await t?.stop() })

const beirut = async () => (await admin('GET', '/admin/waitlist')).body.regions.find((r) => r.region === 'beirut')
const emailsTo = (user) => printed.filter((x) => x.includes(`Email to ${user.email}`)).length

test('signing up on the waitlist needs a region, and counts once the email is confirmed', async () => {
  const form = { name: 'Lea Test', email: 'lea@example.test', password: 'example-only-1', role: 'patient', waitlist: true }
  assert.equal((await t.anonymous('POST', '/auth/register', form)).status, 400)
  assert.equal((await t.anonymous('POST', '/auth/register', { ...form, region: 'nowhere' })).status, 400)
  const { status, body } = await t.anonymous('POST', '/auth/register', { ...form, region: 'beirut' })
  assert.equal(status, 201)
  assert.ok(body.user.waitlist.joinedAt)
  assert.equal((await beirut()).waiting, 0)
  assert.equal((await admin('GET', '/admin/waitlist')).body.unconfirmed, 1)
  await User.updateOne({ email: form.email }, { $set: { emailVerified: true } })
  assert.equal((await beirut()).waiting, 1)
  await User.deleteOne({ email: form.email })
})

test('an ordinary sign-up is not on the waitlist, and only the review team sees the list', async () => {
  const plain = await t.anonymous('POST', '/auth/register', { name: 'Ali Test', email: 'ali@example.test', password: 'example-only-1', role: 'patient', region: 'beirut' })
  assert.equal(plain.body.user.waitlist, undefined)
  const physio = await t.person('physio', 'Nosy Physio')
  assert.ok([401, 403].includes((await physio.api('GET', '/admin/waitlist')).status))
  assert.equal((await t.anonymous('GET', '/admin/waitlist')).status, 401)
})

test('emails go out only when a physio has room, once per person, and joining a physio ends the wait', async () => {
  const p = await t.person('patient', 'Mia Test')
  const other = await t.person('patient', 'Zed Test')
  assert.equal((await p.api('PUT', '/patient/waitlist', {})).status, 400)
  assert.equal((await p.api('PUT', '/patient/waitlist', { region: 'beirut' })).status, 200)
  await other.api('PUT', '/patient/waitlist', { region: 'akkar' })
  assert.equal((await admin('POST', '/admin/waitlist/notify', { region: 'beirut' })).status, 409)

  const physio = await t.person('physio', 'Open Physio', { region: 'beirut', listed: true, languages: ['ar'], profile: { years: 5, specialties: ['sports'] } })
  await User.updateOne({ _id: physio.id }, { $set: { publicId: 'PT-TESTAB', 'verification.firstApprovedAt': new Date() } })
  assert.deepEqual(await beirut(), { region: 'beirut', waiting: 1, toEmail: 1, physios: 1 })

  const both = await Promise.all([1, 2].map(() => admin('POST', '/admin/waitlist/notify', { region: 'beirut' })))
  assert.equal(both[0].body.sent + both[1].body.sent, 1)
  assert.equal(emailsTo(p.user), 1)
  assert.equal(emailsTo(other.user), 0)
  assert.equal((await beirut()).toEmail, 0)
  await User.updateOne({ _id: p.id }, { $set: { 'waitlist.notifiedAt': new Date(Date.now() - 31 * 864e5) } })
  assert.equal((await beirut()).toEmail, 1)

  await t.link(physio, p)
  assert.equal((await beirut()).waiting, 0)
  assert.equal((await p.api('PUT', '/patient/waitlist', { region: 'beirut' })).status, 409)
  await p.api('DELETE', '/patient/physio')
  assert.equal((await beirut()).waiting, 0) // disconnecting does not put them back by itself
})

test('the link in the email takes you off the list, a made-up one does nothing', async () => {
  const p = await t.person('patient', 'Rim Test')
  await p.api('PUT', '/patient/waitlist', { region: 'beirut' })
  const good = leaveToken(p.id)
  for (const token of [undefined, 'x', `${p.id}.${'0'.repeat(64)}`]) assert.equal((await t.anonymous('POST', '/auth/leave-waitlist', { token })).status, 400)
  assert.equal((await beirut()).waiting, 1)
  assert.equal((await t.anonymous('POST', '/auth/leave-waitlist', { token: good })).status, 200)
  assert.equal((await beirut()).waiting, 0)
})
