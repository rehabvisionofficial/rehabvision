// =============================================================================
// directory.js — the rules behind the patients' "Physiotherapists" page:
// what a public profile may contain, when it is visible, who may rate, how
// physios are sorted, and how paid "Featured" slots are shared per region.
// Pure functions (no database), so every rule is tested in directory.test.js.
// =============================================================================

import { isVerified, neverPaid } from './physioStatus.js'
import { REGIONS, regionalDiscount } from './pricing.js'

const DAY = 24 * 3600 * 1000

// Fixed list, translated in the app (frontend/src/i18n/directory.js: specialtyNames)
export const SPECIALTIES = [
  'orthopaedic', 'sports', 'neurological', 'paediatric', 'geriatric',
  'womens_health', 'cardiopulmonary', 'post_surgery', 'chronic_pain', 'home_visits',
]
export const MAX_SPECIALTIES = 5
export const LIMITS = { title: 60, area: 60, clinicAddress: 120, mapUrl: 300, bio: 400, note: 500, report: 300 }
export const MAX_YEARS = 60
export const MAX_FEATURED_NOTES = 3

// Ratings
export const MIN_SESSIONS_TO_RATE = 1 // a completed session with that physio (prevents fake ratings)
export const MIN_RATINGS_FOR_AVERAGE = 3 // before that, the physio shows as "New"
export const PROMPT_AFTER_SESSIONS = 3 // gentle "rate your physio" prompt
// Sorting: every physio starts with BAYES_WEIGHT imaginary ratings of BAYES_PRIOR
// stars. A fixed, cautious prior (not the overall mean, which is often ~4.8)
// is what makes a long good record beat a single 5★.
const BAYES_WEIGHT = 5
const BAYES_PRIOR = 3.5

// Featuring
export const FEATURE_DAYS = [1, 3, 7, 14, 30]
// Longer featuring is cheaper per day: share of the 1-day price paid per day
export const DAY_RATE = { 1: 1, 3: 0.9, 7: 0.8, 14: 0.7, 30: 0.6 }
// pricePerDay = the price of 1 day ($3: 1 day $3, 3 days $8.10, 7 days $16.80, 14 days $29.40, 30 days $54)
export const DEFAULT_SETTINGS = { pricePerDay: 3, slotsPerRegion: 10 }
export const MAX_PRICE_PER_DAY = 100
export const MAX_SLOTS = 50
export const MAX_GRANT_DAYS = 90
export const REMIND_DAYS_BEFORE = 2

const str = (v) => (typeof v === 'string' ? v.trim() : '')

// --- Public profile ------------------------------------------------------------

// Checks the profile form. Returns { profile } (clean values) or { error }.
// Every message is translated by the app (frontend/src/i18n/errors.js).
export function validateProfile(body = {}) {
  const out = {}
  for (const key of ['title', 'area', 'clinicAddress', 'bio']) {
    if (body[key] === undefined) continue
    if (body[key] !== null && typeof body[key] !== 'string') return { error: 'Invalid profile details' }
    const v = str(body[key])
    if (v.length > LIMITS[key]) return { error: `Too long: ${key} (max ${LIMITS[key]} characters)` }
    out[key] = v || null
  }
  if (body.mapUrl !== undefined) {
    const v = str(body.mapUrl)
    if (v) {
      let url = null
      try { url = new URL(v) } catch { /* invalid */ }
      // https only, so a link can't run script (javascript:) or leave the browser unprotected
      if (!url || url.protocol !== 'https:' || v.length > LIMITS.mapUrl) return { error: 'The map link must start with https://' }
    }
    out.mapUrl = v || null
  }
  if (body.years !== undefined) {
    const y = body.years === null || body.years === '' ? null : Number(body.years)
    if (y !== null && (!Number.isInteger(y) || y < 0 || y > MAX_YEARS)) return { error: 'Years of experience must be a whole number from 0 to 60' }
    out.years = y
  }
  if (body.specialties !== undefined) {
    if (!Array.isArray(body.specialties) || body.specialties.some((s) => !SPECIALTIES.includes(s))) return { error: 'Unknown specialty' }
    const unique = [...new Set(body.specialties)]
    if (unique.length > MAX_SPECIALTIES) return { error: 'Choose up to 5 specialties' }
    out.specialties = unique
  }
  for (const key of ['homeVisits', 'online', 'whatsapp']) {
    if (body[key] !== undefined) out[key] = body[key] === true
  }
  return { profile: out }
}

// What still stops the profile from being shown (in checklist order)
export function profileMissing(physio, now = new Date()) {
  const missing = []
  if (!isVerified(physio, now)) missing.push('verified')
  if (neverPaid(physio)) missing.push('plan')
  if (!physio?.listed) missing.push('listed')
  if (!physio?.region || !REGIONS[physio.region]) missing.push('region')
  if (!Number.isInteger(physio?.profile?.years)) missing.push('years')
  return missing
}

export const isPublic = (physio, now = new Date()) => profileMissing(physio, now).length === 0

// "Maria Haddad" -> "Maria H." (what a patient's note shows when they choose their name)
export function shortName(name) {
  const parts = str(name).split(/\s+/).filter(Boolean)
  if (!parts.length) return null
  const first = parts[0].slice(0, 40)
  return parts.length > 1 ? `${first} ${[...parts[parts.length - 1]][0].toUpperCase()}.` : first
}

// --- Ratings -------------------------------------------------------------------

export const canRate = (completedSessions) => Number.isInteger(completedSessions) && completedSessions >= MIN_SESSIONS_TO_RATE

// Checks a rating form. Returns { rating } or { error }.
export function validateRating(body = {}) {
  const stars = body.stars
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: 'Choose 1 to 5 stars' }
  if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') return { error: 'Invalid rating' }
  const note = str(body.note)
  if (note.length > LIMITS.note) return { error: 'Notes can be up to 500 characters' }
  return { rating: { stars, note: note || null, showName: body.showName === true, allowFeature: body.allowFeature === true } }
}

// Average stars from a list of star counts, 1 decimal
export function averageOf(starsList) {
  const valid = starsList.filter((s) => Number.isInteger(s) && s >= 1 && s <= 5)
  if (!valid.length) return { avg: 0, count: 0 }
  const avg = valid.reduce((a, b) => a + b, 0) / valid.length
  return { avg: Math.round(avg * 10) / 10, count: valid.length }
}

// What patients see: the average only from 3 ratings, else "New"
export function ratingSummary(rating) {
  const count = rating?.count ?? 0
  return count >= MIN_RATINGS_FOR_AVERAGE ? { avg: rating.avg, count, isNew: false } : { avg: null, count, isNew: true }
}

// Bayesian average, so 1 rating of 5★ doesn't beat 40 ratings of 4.8★
export function bayesScore(rating) {
  const count = rating?.count ?? 0
  const avg = rating?.avg ?? 0
  return (avg * count + BAYES_PRIOR * BAYES_WEIGHT) / (count + BAYES_WEIGHT)
}

// --- Featuring -----------------------------------------------------------------

// Is this featuring placement running now? (Expiry is checked by date at
// read time, so nothing has to run on a timer.)
export const isActiveFeature = (f, now = new Date()) =>
  f?.status === 'active' && !!f.startsAt && !!f.endsAt && new Date(f.startsAt) <= now && new Date(f.endsAt) > now

// Status as people should see it: an "active" placement whose time is over has ended,
// and one confirmed for a later date (the region was full) is "scheduled".
export function featureState(f, now = new Date()) {
  if (f?.status !== 'active') return f?.status
  if (new Date(f.endsAt) <= now) return 'ended'
  if (new Date(f.startsAt) > now) return 'scheduled'
  return 'active'
}

export const daysLeft = (f, now = new Date()) => Math.max(0, Math.ceil((new Date(f.endsAt) - now) / DAY))

// Price of featuring: days × the 1-day price × the duration's day rate (longer is
// cheaper per day), minus the physio's regional discount (the same rule as the
// plans). Rounded to cents. The quote's pricePerDay is what one day costs at that duration.
export function featuringQuote({ days, pricePerDay, region }) {
  const regionalPct = regionalDiscount(region)
  const list = Math.round(days * pricePerDay * (DAY_RATE[days] ?? 1) * 100) / 100
  const amount = Math.round(list * (1 - regionalPct / 100) * 100) / 100
  return { days, pricePerDay: Math.round((list / days) * 100) / 100, regionalPct, list, amount }
}

// The earliest moment, from `now`, at which a placement of `days` days fits in a
// region without ever going over `slots` at once. `taken` = the region's active
// and scheduled placements ({ startsAt, endsAt }).
export function nextFreeStart({ taken = [], slots, days, now = new Date() }) {
  const len = days * DAY
  const spans = taken
    .map((f) => ({ s: new Date(f.startsAt).getTime(), e: new Date(f.endsAt).getTime() }))
    .filter((f) => f.e > now.getTime())
  const fits = (start) => {
    const end = start + len
    const inside = spans.filter((f) => f.s < end && f.e > start)
    // the most placements at once inside [start, end) is reached at its start or at a placement's start
    const points = [start, ...inside.map((f) => f.s).filter((s) => s > start && s < end)]
    return points.every((p) => inside.filter((f) => f.s <= p && f.e > p).length < slots)
  }
  const candidates = [now.getTime(), ...spans.map((f) => f.e)].filter((t) => t >= now.getTime()).sort((a, b) => a - b)
  for (const c of candidates) if (fits(c)) return new Date(c)
  return new Date(Math.max(now.getTime(), ...spans.map((f) => f.e))) // not reached: the last end always fits
}

// Fisher–Yates shuffle (random order of featured physios on every page load)
export function shuffle(list, random = Math.random) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Order of the directory. Featured physios for the chosen region come first,
// in random order (clearly labelled), then everyone else by the patient's choice:
//   best (default): Bayesian rating -> number of ratings -> years of experience
//   rating: highest average (only physios with an average shown) -> count
//   experience: most years -> Bayesian rating
// Each item: { id, featured, rating: { avg, count }, years, name }
export function sortDirectory(items, { sort = 'best', random = Math.random } = {}) {
  const score = (p) => bayesScore(p.rating)
  const shown = (p) => ((p.rating?.count ?? 0) >= MIN_RATINGS_FOR_AVERAGE ? p.rating.avg : -1)
  const byName = (a, b) => String(a.name).localeCompare(String(b.name))
  const compare = {
    best: (a, b) => score(b) - score(a) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0) || (b.years ?? 0) - (a.years ?? 0) || byName(a, b),
    rating: (a, b) => shown(b) - shown(a) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0) || score(b) - score(a) || byName(a, b),
    experience: (a, b) => (b.years ?? 0) - (a.years ?? 0) || score(b) - score(a) || byName(a, b),
  }[sort] ?? null
  const rest = items.filter((p) => !p.featured).sort(compare ?? (() => 0))
  return [...shuffle(items.filter((p) => p.featured), random), ...rest]
}

// Search text: case- and accent-insensitive, Arabic-friendly (no change for Arabic letters)
export const fold = (s) => str(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

export const SORTS = ['best', 'rating', 'experience']
