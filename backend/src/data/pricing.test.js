// Run: node --test src/data/pricing.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { locationAid, quote, suggestedAid, MAX_TOTAL } from './pricing.js'

test('the clinic location part of aid matches the business plan table (slide 6)', () => {
  const expected = {
    beirut: 0, keserwan_jbeil: 0, mount_lebanon: 5, north_koura: 15, bekaa: 25,
    north_tripoli: 30, south: 30, nabatieh: 40, baalbek_hermel: 40, akkar: 50,
  }
  for (const [region, pct] of Object.entries(expected)) assert.equal(locationAid(region), pct, region)
  // there is no regional discount: without approved aid a plan costs the same everywhere
  for (const region of Object.keys(expected)) assert.equal(quote({ region }).monthly, 20, region)
})

test('total discount caps at 75% and never goes below $6', () => {
  const q = quote({ plan: 'practice', aidPct: 90 })
  assert.equal(q.discountPct, 75)
  assert.equal(q.monthly, 12.5)
  assert.equal(quote({ plan: 'starter', aidPct: 75 }).monthly, 6)
})

test('a sponsor can pay past the cap, annual is 10 months for 12', () => {
  assert.equal(quote({ aidPct: 70, sponsorPct: 100 }).monthly, 0)
  const a = quote({ plan: 'growth', annual: true })
  assert.equal(a.dueNow, 350)
  assert.equal(a.months, 12)
})

test('aid suggestion adds the clinic location and the tracks', () => {
  assert.equal(suggestedAid({ A: true, B: 'under250' }), 70)
  assert.equal(suggestedAid({ C: 'lostPatients', D: true }), 40)
  assert.equal(suggestedAid({}), 0)
  assert.equal(suggestedAid({}, 'akkar'), 50)
  assert.equal(suggestedAid({ D: true }, 'bekaa'), 45)
})

test('the website uses the same pricing file', async () => {
  const { readFile } = await import('node:fs/promises')
  const here = await readFile(new URL('./pricing.js', import.meta.url), 'utf8')
  const site = await readFile(new URL('../../../frontend/src/billing/pricing.js', import.meta.url), 'utf8')
  assert.equal(site, here, 'copy backend/src/data/pricing.js to frontend/src/billing/pricing.js')
})

test('aid never pushes the discount past the cap (so never past 100%)', () => {
  // every track at its highest: 30 + 40 + 30 + 20 = 120% before the cap
  const all = { A: true, B: 'under250', C: 'damaged', D: true }
  assert.equal(suggestedAid(all), MAX_TOTAL)
  assert.equal(suggestedAid(all, 'akkar'), MAX_TOTAL)
  const q = quote({ plan: 'growth', aidPct: 75 })
  assert.ok(q.discountPct <= MAX_TOTAL)
  assert.ok(q.monthly >= 0)
  const sponsored = quote({ plan: 'growth', aidPct: 75, sponsorPct: 100 })
  assert.equal(sponsored.monthly, 0) // a full sponsor is exactly 100%, never more
})
