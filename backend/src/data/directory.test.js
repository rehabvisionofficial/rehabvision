// Rules of the patients' Physiotherapists page: profile validation and
// visibility, rating eligibility and averages, sorting, and featuring slots,
// price, order and expiry. Run: cd backend && node --test
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FEATURE_DAYS, MAX_SPECIALTIES, SPECIALTIES, averageOf, bayesScore, canRate, daysLeft, featureState, featuringQuote, fold,
  isActiveFeature, isPublic, nextFreeStart, profileMissing, ratingSummary, shortName, shuffle, sortDirectory, validateProfile, validateRating,
} from './directory.js'
import { regionalDiscount } from './pricing.js'

const DAY = 24 * 3600 * 1000
const NOW = new Date('2026-12-01T12:00:00Z')
const at = (days) => new Date(NOW.getTime() + days * DAY)

// A physio who meets every rule, so each test can break exactly one
const physio = (over = {}) => ({
  listed: true,
  region: 'beirut',
  verification: { status: 'approved', verifiedUntil: at(200) },
  profile: { years: 5 },
  billing: { paidUntil: at(30) },
  ...over,
})

describe('public profile', () => {
  test('visible only when verified, listed, with region and years', () => {
    assert.equal(isPublic(physio(), NOW), true)
    assert.deepEqual(profileMissing(physio({ listed: false }), NOW), ['listed'])
    assert.deepEqual(profileMissing(physio({ region: null }), NOW), ['region'])
    assert.deepEqual(profileMissing(physio({ region: 'atlantis' }), NOW), ['region'])
    assert.deepEqual(profileMissing(physio({ profile: {} }), NOW), ['years'])
    assert.deepEqual(profileMissing(physio({ billing: {} }), NOW), ['plan']) // never paid: not shown
  })

  test('physios whose verification is pending for the first time are NOT shown', () => {
    assert.deepEqual(profileMissing(physio({ verification: { status: 'pending' } }), NOW), ['verified'])
    assert.equal(isPublic(physio({ verification: { status: 'rejected', verifiedUntil: at(10) } }), NOW), false)
  })

  test('a yearly renewal under review still counts as verified; an overdue one does not', () => {
    assert.equal(isPublic(physio({ verification: { status: 'pending', verifiedUntil: at(5) } }), NOW), true)
    assert.equal(isPublic(physio({ verification: { status: 'approved', verifiedUntil: at(-31) } }), NOW), false)
  })

  test('a physio banned by the review team is never shown, even when verified and listed', () => {
    assert.equal(isPublic(physio({ banned: { at: at(-1), reason: 'fake documents' } }), NOW), false)
    assert.deepEqual(profileMissing(physio({ banned: { at: at(-1) } }), NOW), ['verified'])
  })

  test('profile fields are length-checked and cleaned', () => {
    assert.deepEqual(validateProfile({ title: '  Physiotherapist, MSc ', area: 'Hamra', bio: '' }).profile, { title: 'Physiotherapist, MSc', area: 'Hamra', bio: null })
    assert.equal(validateProfile({ title: 'x'.repeat(61) }).error, 'Too long: title (max 60 characters)')
    assert.equal(validateProfile({ area: 'x'.repeat(61) }).error, 'Too long: area (max 60 characters)')
    assert.equal(validateProfile({ bio: 'x'.repeat(401) }).error, 'Too long: bio (max 400 characters)')
    assert.ok(validateProfile({ bio: 'x'.repeat(400) }).profile)
    assert.equal(validateProfile({ title: 42 }).error, 'Invalid profile details')
  })

  test('years of experience: whole number 0–60', () => {
    assert.equal(validateProfile({ years: 0 }).profile.years, 0)
    assert.equal(validateProfile({ years: '12' }).profile.years, 12)
    for (const bad of [-1, 61, 2.5, 'abc']) assert.match(validateProfile({ years: bad }).error, /^Years of experience/)
  })

  test('up to 5 specialties from the fixed list', () => {
    assert.deepEqual(validateProfile({ specialties: ['sports', 'sports', 'neurological'] }).profile.specialties, ['sports', 'neurological'])
    assert.equal(validateProfile({ specialties: SPECIALTIES.slice(0, MAX_SPECIALTIES + 1) }).error, 'Choose up to 5 specialties')
    assert.equal(validateProfile({ specialties: ['astrology'] }).error, 'Unknown specialty')
    assert.equal(validateProfile({ specialties: 'sports' }).error, 'Unknown specialty')
  })

  test('map links must be https (no javascript: links)', () => {
    assert.equal(validateProfile({ mapUrl: 'https://maps.app.goo.gl/abc' }).profile.mapUrl, 'https://maps.app.goo.gl/abc')
    assert.equal(validateProfile({ mapUrl: '' }).profile.mapUrl, null)
    for (const bad of ['javascript:alert(1)', 'http://maps.example.com', 'not a url']) {
      assert.equal(validateProfile({ mapUrl: bad }).error, 'The map link must start with https://')
    }
  })

  test('toggles only accept true', () => {
    assert.deepEqual(validateProfile({ homeVisits: 'yes', online: true, whatsapp: 1 }).profile, { homeVisits: false, online: true, whatsapp: false })
  })

  test('note author shows as first name + initial', () => {
    assert.equal(shortName('Maria Haddad'), 'Maria H.')
    assert.equal(shortName('  Jean  Paul  Khoury '), 'Jean K.')
    assert.equal(shortName('Rami'), 'Rami')
    assert.equal(shortName('ليلى حداد'), 'ليلى ح.')
    assert.equal(shortName(''), null)
  })
})

describe('ratings', () => {
  test('only after at least one completed session', () => {
    assert.equal(canRate(0), false)
    assert.equal(canRate(1), true)
    assert.equal(canRate(undefined), false)
  })

  test('1–5 whole stars, optional note up to 500 characters', () => {
    assert.deepEqual(validateRating({ stars: 4, note: '  Very helpful ', showName: true, allowFeature: true }).rating,
      { stars: 4, note: 'Very helpful', showName: true, allowFeature: true })
    assert.deepEqual(validateRating({ stars: 5 }).rating, { stars: 5, note: null, showName: false, allowFeature: false })
    for (const bad of [0, 6, 4.5, '5', null]) assert.equal(validateRating({ stars: bad }).error, 'Choose 1 to 5 stars')
    assert.equal(validateRating({ stars: 3, note: 'x'.repeat(501) }).error, 'Notes can be up to 500 characters')
    assert.equal(validateRating({ stars: 3, note: {} }).error, 'Invalid rating')
  })

  test('consent flags only count when explicitly true', () => {
    assert.deepEqual(validateRating({ stars: 3, showName: 'true', allowFeature: 1 }).rating, { stars: 3, note: null, showName: false, allowFeature: false })
  })

  test('average with 1 decimal and the count', () => {
    assert.deepEqual(averageOf([5, 4, 4]), { avg: 4.3, count: 3 })
    assert.deepEqual(averageOf([]), { avg: 0, count: 0 })
    assert.deepEqual(averageOf([5, 9, 0, 3]), { avg: 4, count: 2 }) // invalid values ignored
  })

  test('the average is hidden until 3 ratings ("New")', () => {
    assert.deepEqual(ratingSummary({ avg: 5, count: 2 }), { avg: null, count: 2, isNew: true })
    assert.deepEqual(ratingSummary({ avg: 4.7, count: 3 }), { avg: 4.7, count: 3, isNew: false })
    assert.deepEqual(ratingSummary(undefined), { avg: null, count: 0, isNew: true })
  })

  test('Bayesian average: 1 rating of 5★ does not beat 40 ratings of 4.8★', () => {
    assert.ok(bayesScore({ avg: 4.8, count: 40 }) > bayesScore({ avg: 5, count: 1 }))
    assert.ok(bayesScore({ avg: 5, count: 1 }) > bayesScore({ avg: 0, count: 0 }))
  })
})

describe('directory order', () => {
  const p = (name, avg, count, years, featured = false) => ({ name, rating: { avg, count }, years, featured })
  const noRandom = () => 0

  test('best match: Bayesian rating, then number of ratings, then years', () => {
    const list = [p('One5', 5, 1, 30), p('Many48', 4.8, 40, 2), p('New', 0, 0, 10), p('Many48b', 4.8, 40, 9), p('Many3', 3, 20, 40)]
    assert.deepEqual(sortDirectory(list).map((x) => x.name), ['Many48b', 'Many48', 'One5', 'New', 'Many3'])
  })

  test('featured physios come first, the rest follow the chosen sort', () => {
    const list = [p('A', 4.9, 50, 3), p('F1', 3, 3, 1, true), p('B', 4, 10, 20), p('F2', 4, 3, 1, true)]
    const out = sortDirectory(list, { sort: 'experience', random: noRandom })
    assert.deepEqual(out.slice(0, 2).map((x) => x.featured), [true, true])
    assert.deepEqual(out.slice(2).map((x) => x.name), ['B', 'A'])
  })

  test('highest rated ignores averages that are not shown yet (under 3 ratings)', () => {
    const list = [p('Two5', 5, 2, 1), p('Three4', 4, 3, 1), p('Ten45', 4.5, 10, 1)]
    assert.deepEqual(sortDirectory(list, { sort: 'rating' }).map((x) => x.name), ['Ten45', 'Three4', 'Two5'])
  })

  test('featured order is random on each load (shuffle keeps every item)', () => {
    const items = ['a', 'b', 'c', 'd', 'e']
    const seq = [0.9, 0.1, 0.5, 0.3]
    let i = 0
    const out = shuffle(items, () => seq[i++ % seq.length])
    assert.deepEqual([...out].sort(), items)
    assert.notDeepEqual(out, items)
    const seen = new Set(Array.from({ length: 30 }, () => shuffle(['x', 'y', 'z']).join('')))
    assert.ok(seen.size > 1)
  })

  test('search ignores case and accents', () => {
    assert.ok(fold('Clinique Hélène').includes(fold('helene')))
    assert.ok(fold('PhysioCare BEIRUT').includes(fold('physiocare')))
  })
})

describe('featuring', () => {
  test('durations are 1, 3, 7, 14 or 30 days', () => {
    assert.deepEqual(FEATURE_DAYS, [1, 3, 7, 14, 30])
  })

  test('$3 for 1 day, then cheaper per day the longer it runs', () => {
    const totals = FEATURE_DAYS.map((days) => featuringQuote({ days, pricePerDay: 3, region: 'beirut' }))
    assert.deepEqual(totals.map((q) => q.amount), [3, 8.1, 16.8, 29.4, 54])
    const perDay = totals.map((q) => q.pricePerDay)
    assert.ok(perDay.every((p, i) => i === 0 || p < perDay[i - 1]))
  })

  test('the regional discount comes off the tiered price', () => {
    const akkar = featuringQuote({ days: 30, pricePerDay: 3, region: 'akkar' })
    assert.equal(akkar.regionalPct, regionalDiscount('akkar'))
    assert.equal(akkar.amount, Math.round(54 * (1 - regionalDiscount('akkar') / 100) * 100) / 100)
  })

  test('active only between start and end (expiry checked by date)', () => {
    const f = { status: 'active', startsAt: at(-1), endsAt: at(6) }
    assert.equal(isActiveFeature(f, NOW), true)
    assert.equal(featureState(f, NOW), 'active')
    assert.equal(daysLeft(f, NOW), 6)
    assert.equal(isActiveFeature(f, at(6)), false)
    assert.equal(featureState(f, at(6)), 'ended')
    assert.equal(featureState({ ...f, startsAt: at(2) }, NOW), 'scheduled')
    assert.equal(isActiveFeature({ ...f, status: 'pending' }, NOW), false)
    assert.equal(featureState({ ...f, status: 'cancelled' }, NOW), 'cancelled')
  })

  test('a free slot starts now', () => {
    const taken = [{ startsAt: at(-2), endsAt: at(5) }, { startsAt: at(-1), endsAt: at(9) }]
    assert.deepEqual(nextFreeStart({ taken, slots: 3, days: 7, now: NOW }), NOW)
  })

  test('a full region starts when the first slot frees up', () => {
    const taken = [{ startsAt: at(-2), endsAt: at(5) }, { startsAt: at(-1), endsAt: at(9) }, { startsAt: at(-3), endsAt: at(3) }]
    assert.deepEqual(nextFreeStart({ taken, slots: 3, days: 7, now: NOW }), at(3))
  })

  test('placements booked for later are respected (never more than the slots at once)', () => {
    // 2 slots: one running until day 3, one booked from day 4 to 11, one running until day 20
    const taken = [{ startsAt: at(-1), endsAt: at(3) }, { startsAt: at(4), endsAt: at(11) }, { startsAt: at(-5), endsAt: at(20) }]
    // day 3 is free for one day only, so a 7-day placement waits until day 11
    assert.deepEqual(nextFreeStart({ taken, slots: 2, days: 7, now: NOW }), at(11))
    // a 1-day placement fits on day 3
    assert.deepEqual(nextFreeStart({ taken, slots: 2, days: 1, now: NOW }), at(3))
  })

  test('ended placements do not take a slot', () => {
    const taken = [{ startsAt: at(-10), endsAt: at(-1) }, { startsAt: at(-10), endsAt: at(-2) }, { startsAt: at(-10), endsAt: at(-3) }]
    assert.deepEqual(nextFreeStart({ taken, slots: 3, days: 30, now: NOW }), NOW)
  })
})
