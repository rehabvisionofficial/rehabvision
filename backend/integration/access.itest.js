// What a physio can open from sign-up to payment, through the real API.
// Run: npm run test:integration
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { startApi } from './harness.js'

const DAY = 864e5
const ago = (n) => new Date(Date.now() - n * DAY)
let t, User, admin
before(async () => {
  t = await startApi()
  ;({ default: User } = await import('../src/models/User.js'))
  const reviewer = await t.person('physio', 'Test Reviewer')
  process.env.ADMIN_EMAILS = reviewer.user.email
  admin = async (path, body) => (await reviewer.api('POST', `/admin${path}`, body)).status
})
after(async () => { await t?.stop() })

const newcomer = (joined, verification = {}, billing = {}) =>
  t.person('physio', 'New Physio', { createdAt: ago(joined), verification, billing })
const approved = (n) => ({ status: 'approved', firstApprovedAt: ago(n), reviewedAt: ago(n), verifiedUntil: ago(-300) })
const template = { name: 'Knee', exercises: [] }
const stage = async (p) => (await p.api('GET', '/physio/account')).body.access.stage
// [invite a patient, make a template, demo closed]
const can = async (p) => [
  (await p.api('POST', '/physio/invites', { label: 'x' })).status,
  (await p.api('POST', '/physio/templates', template)).status,
  (await p.api('GET', '/demo')).body.demo.closed,
]

test('each step opens only what it should', async () => {
  const demo = await newcomer(3)
  assert.equal(await stage(demo), 'demo')
  assert.deepEqual(await can(demo), [403, 403, false])
  assert.equal((await demo.api('POST', '/demo/request')).status, 201)
  assert.equal((await demo.api('GET', '/auth/me')).body.user.stage, 'demo')

  const late = await newcomer(31)
  assert.equal(await stage(late), 'verify')
  assert.deepEqual(await can(late), [403, 403, true])
  assert.equal((await late.api('POST', '/demo/request')).status, 403)
  assert.equal((await late.api('PUT', '/physio/profile', { region: 'beirut', phone: '+96170123456' })).status, 200) // can still verify

  const week = await newcomer(40, approved(2))
  assert.equal(await stage(week), 'explore')
  const [invite, made] = await can(week)
  assert.equal(invite, 402)
  assert.ok(![402, 403].includes(made)) // allowed in (the empty template itself is refused)

  const over = await newcomer(40, approved(8))
  assert.equal(await stage(over), 'pay')
  assert.deepEqual(await can(over), [402, 402, true])
  assert.equal((await over.api('GET', '/physio/account')).body.whishNumber?.length > 0, true)
  assert.equal((await over.api('PUT', '/physio/billing/plan', { plan: 'growth' })).status, 200)
  assert.equal((await over.api('POST', '/physio/billing/cancel', {})).status, 409)
  await User.updateOne({ _id: over.id }, { $set: { 'billing.paidUntil': ago(-30) } })
  assert.equal(await stage(over), 'full')
  assert.equal((await can(over))[0], 201)
})

test('someone who never paid but has patients keeps seeing them, without taking new ones', async () => {
  const p = await newcomer(60, approved(40))
  await t.person('patient', 'Test Patient', { physio: p.id })
  assert.equal(await stage(p), 'paused')
  assert.equal((await p.api('GET', '/physio/overview')).body.counts.patients, 1)
  assert.equal((await p.api('POST', '/physio/invites', { label: 'x' })).status, 402)
})

test('the review team: approval starts the week, or the pilot’s 30 days once', async () => {
  const p = await newcomer(20, { status: 'pending', submittedAt: ago(1) })
  assert.equal(await admin(`/verification/${p.id}`, { decision: 'approve' }), 200)
  assert.equal(await stage(p), 'explore')

  const pilot = await newcomer(20, { status: 'pending', submittedAt: ago(1) })
  assert.equal(await admin(`/physio/${pilot.id}/pilot`, { on: true }), 200)
  assert.equal(await stage(pilot), 'demo') // nothing starts before the documents
  assert.equal(await admin(`/verification/${pilot.id}`, { decision: 'approve' }), 200)
  assert.equal(await stage(pilot), 'full')
  const until = async () => +(await User.findById(pilot.id)).billing.paidUntil
  const first = await until()
  assert.ok(Math.abs(first - Date.now() - 30 * DAY) < 6e4)
  await admin(`/physio/${pilot.id}/pilot`, { on: false })
  await admin(`/physio/${pilot.id}/pilot`, { on: true })
  assert.equal(await until(), first)

  // sent on day 10 of 30, rejected now: 20 days left again
  const no = await newcomer(50, { status: 'pending', submittedAt: ago(40) })
  assert.equal(await admin(`/verification/${no.id}`, { decision: 'reject', note: 'blurry' }), 200)
  assert.equal(await stage(no), 'demo')
  assert.ok(Math.abs(new Date((await User.findById(no.id)).verification.verifyBy) - Date.now() - 20 * DAY) < 6e4)
})

test('financial aid: the clinic location is confirmed there, and no longer changes a price by itself', async () => {
  const { default: Document } = await import('../src/models/Document.js')
  const apply = (p, extra = {}) => p.api('POST', '/physio/aid', { tracks: {}, location: true, declaration: true, consent: true, ...extra })
  const from = (region) => t.person('physio', 'Aid Physio', { createdAt: ago(40), verification: approved(2), billing: { plan: 'starter' }, region })
  const price = async (p) => (await p.api('GET', '/physio/account')).body.quote.monthly

  const akkar = await from('akkar')
  assert.equal(await price(akkar), 20) // no automatic discount
  assert.equal((await apply(akkar, { location: false })).status, 400)
  assert.equal((await apply(akkar)).status, 400) // no workplace proof yet
  await Document.collection.insertOne({ owner: (await User.findById(akkar.id))._id, kind: 'workplace' })
  assert.equal((await apply(akkar)).status, 200) // the location alone can be the reason
  assert.equal((await User.findById(akkar.id)).aid.suggestedPct, 50)
  assert.equal(await price(akkar), 20) // still full price until the team decides
  assert.equal(await admin(`/aid/${akkar.id}`, { decision: 'approve', pct: 76 }), 400)
  assert.equal(await admin(`/aid/${akkar.id}`, { decision: 'approve', pct: 50 }), 200)
  assert.equal(await price(akkar), 10)

  const beirut = await from('beirut')
  assert.equal((await apply(beirut)).status, 400) // nothing to ask aid for
  assert.equal((await apply(await from(undefined), { tracks: { D: true } })).status, 400) // no region to confirm
})
