// The public website: every language has every text, the sample data behaves
// like the real app, and links and numbers are built right.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PUBLIC } from './public.js'
import en from './site/en.js'
import {
  SAMPLE_PATIENTS, TOUR_PLAN, attentionReasons, cleanInvite, mailtoLink, patientCount, pilotMessage, planFor, sampleTrace, targetLimits, whatsappLink,
} from '../components/site/siteLogic.js'

const LANGS = ['fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr']

// "a.b.0" for every text; functions count as "fn/<number of arguments>"
function shape(x, path = '') {
  if (typeof x === 'function') return [`${path} fn/${x.length}`]
  if (typeof x === 'string') {
    assert.ok(x.trim(), `empty text at ${path}`)
    return [path]
  }
  return Object.keys(x).flatMap((k) => shape(x[k], `${path}.${k}`))
}

for (const lang of LANGS) {
  test(`${lang}: same texts as English, all translated`, async () => {
    const other = (await import(`./site/${lang}.js`)).default
    assert.deepEqual(shape(other).sort(), shape(en).sort())
    assert.deepEqual(shape(PUBLIC[lang]).sort(), shape(PUBLIC.en).sort())
    assert.notEqual(other.hero.title, en.hero.title)
  })
}

test('the FAQ gives the real number of exercises', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../../backend/src/data/rehabilitation_exercises_mediapipe.json', import.meta.url), 'utf8'))
  assert.ok(en.faq.physioItems.some(([, a]) => a.includes(`${catalog.exercises.length} built-in`)))
})

test('sample patients: the same two need attention as the app would flag', () => {
  const flagged = Object.fromEntries(SAMPLE_PATIENTS.map((p) => [p.id, attentionReasons(p.sessions).map(([k]) => k)]))
  assert.deepEqual(flagged, { maya: [], karim: ['flagLowQuality', 'flagPain'], nour: [], jad: ['quiet'] })
})

test('sample plans: the target stays inside the safe range, whichever way the exercise goes', () => {
  assert.deepEqual(targetLimits({ startAngle: 10, targetAngle: 90, permittedMin: 0, permittedMax: 90 }), [20, 90])
  assert.deepEqual(targetLimits({ startAngle: 90, targetAngle: 15, permittedMin: 0, permittedMax: 100 }), [0, 80])
})

test('sample session: the real counter finds the planned repetitions, one of them short', () => {
  const { frames, reps } = sampleTrace()
  assert.equal(reps.length, TOUR_PLAN.reps)
  assert.equal(frames.at(-1).reps, TOUR_PLAN.reps)
  assert.deepEqual(reps.map((r) => r.reachedTarget), [true, true, false, true, true])
})

test('invitation: a code or a whole link, anything else refused', () => {
  assert.equal(cleanInvite(' k7qm-29xh '), 'K7QM-29XH')
  assert.equal(cleanInvite('https://www.rehabvision.org/join/K7QM-29XH'), 'K7QM-29XH')
  assert.equal(cleanInvite('K7QM'), null)
  assert.equal(cleanInvite(''), null)
})

test('patients: whole numbers a plan can hold, and the smallest plan that fits', () => {
  assert.deepEqual(['1', '50', '51', '0', '2.5', '', 'x'].map(patientCount), [1, 50, null, null, null, null, null])
  assert.deepEqual([10, 11, 26].map(planFor), ['starter', 'growth', 'practice'])
})

test('links: text is escaped, empty answers are left out', () => {
  assert.equal(new URL(whatsappLink('a & b')).searchParams.get('text'), 'a & b\n\nhttps://www.rehabvision.org/for-physiotherapists')
  assert.equal(pilotMessage([['Name', ' Rana '], ['Clinic', '']]), 'Name: Rana')
  assert.equal(mailtoLink('x@y.z', 'A&B', 'l1\nl2'), 'mailto:x@y.z?subject=A%26B&body=l1%0D%0Al2')
})
