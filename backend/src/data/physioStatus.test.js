import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accessStage, addDays, isPaused, startPilotDays, verifyByAfterReview } from './physioStatus.js'

const now = new Date('2027-03-01')
const day = (n) => addDays(now, n)

test('before a payment: demo, then documents only; approved: a week, then payment only', () => {
  const stage = (joined, verification) => accessStage({ createdAt: day(joined), verification }, now)
  assert.equal(stage(-29), 'demo')
  assert.equal(stage(-30), 'verify')
  assert.equal(stage(-60, { status: 'pending', submittedAt: day(-35) }), 'demo') // waiting for us doesn't count
  assert.equal(stage(-60, { status: 'rejected' }), 'verify')
  const approved = (n, extra) => ({ status: 'approved', firstApprovedAt: day(n), verifiedUntil: day(300), ...extra })
  assert.equal(stage(-60, approved(-6)), 'explore')
  assert.equal(stage(-60, approved(-7)), 'pay')
  assert.equal(stage(-400, approved(-370, { reviewedAt: day(-1) })), 'pay') // a yearly renewal is not a new week
  assert.equal(stage(-60, { status: 'approved', reviewedAt: day(-100), verifiedUntil: day(200) }), 'pay') // approved before this rule
})

test('rejected documents give back the days that were left when they were sent', () => {
  const physio = { createdAt: day(-40), verification: { status: 'rejected', submittedAt: day(-20) } } // sent on day 20
  assert.deepEqual(verifyByAfterReview(physio, now), day(10))
})

test('paid: everything, then 7 grace days, then paused', () => {
  const stage = (paidUntil) => accessStage({ createdAt: day(-400), billing: { paidUntil } }, now)
  assert.deepEqual([stage(day(1)), stage(day(-6)), stage(day(-7))], ['full', 'full', 'paused'])
  assert.deepEqual([isPaused({ createdAt: now }, now), isPaused({ billing: { paidUntil: day(1) } }, now)], [true, false])
})

test('pilot: 30 free days once approved, given once, then 12 months at half price', () => {
  const physio = { createdAt: day(-5), billing: { pilotUntil: day(365) } }
  startPilotDays(physio, now)
  assert.equal(physio.billing.paidUntil, undefined) // not approved yet
  physio.verification = { status: 'approved', firstApprovedAt: now, verifiedUntil: day(365) }
  startPilotDays(physio, now)
  assert.deepEqual(physio.billing.paidUntil, day(30))
  assert.equal(accessStage(physio, now), 'full')
  assert.equal(physio.billing.pilotUntil.toISOString().slice(0, 7), '2028-03')
  startPilotDays(physio, day(10))
  assert.deepEqual(physio.billing.paidUntil, day(30))
  const paying = { ...physio, billing: { paidUntil: day(20), pilotUntil: day(365) } }
  startPilotDays(paying, now)
  assert.deepEqual(paying.billing.paidUntil, day(50)) // on top of what is already paid
})

test('a cancelled subscription pauses when the paid time ends, with no grace days', () => {
  const now = new Date('2026-06-01')
  const billing = { paidUntil: new Date('2026-05-28'), cancelledAt: new Date('2026-05-01') }
  assert.equal(isPaused({ createdAt: new Date('2025-01-01'), billing }, now), true)
  assert.equal(isPaused({ createdAt: new Date('2025-01-01'), billing: { ...billing, paidUntil: new Date('2026-06-10') } }, now), false)
})

test('the Whish number is only given to verified physios', async () => {
  const { whishNumberFor } = await import('./physioStatus.js')
  const now = new Date('2026-06-01')
  const verified = { verification: { status: 'approved', verifiedUntil: new Date('2027-01-01') } }
  assert.equal(whishNumberFor(verified, now, {}), '+961 03 746 421')
  assert.equal(whishNumberFor({ verification: { status: 'pending' } }, now, {}), null)
  assert.equal(whishNumberFor({}, now, {}), null)
  assert.equal(whishNumberFor(verified, now, { WHISH_NUMBER: '+961 1 111 111' }), '+961 1 111 111')
})
