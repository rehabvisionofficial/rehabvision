// Every app language has every key of the self-contained text files
// (Physiotherapists page, physio-made exercises, admin page), with the same
// type and, for functions, the same number of arguments. Fails as soon as a
// translation is missing. Run: cd frontend && node --test src/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DIRECTORY } from './directory.js'
import { CUSTOM } from './custom.js'
import { ADMIN } from './admin.js'
import { SUPPORT } from './support.js'
import { HISTORY } from './history.js'
import { DEMO } from './demo.js'
import { ONBOARDING } from './onboarding.js'
import { SEO } from './seo.js'
import { WAITLIST } from './waitlist.js'
import { CARE } from './care/index.js'

const LANGS = ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr'] // AppLanguage.jsx APP_LANGS

const shape = (obj, prefix = '') => Object.entries(obj).flatMap(([k, v]) => {
  if (typeof v === 'function') return [`${prefix}${k}:fn${v.length}`]
  if (v && typeof v === 'object') return shape(v, `${prefix}${k}.`)
  return [`${prefix}${k}:${typeof v}`]
}).sort()

for (const [name, table] of Object.entries({ DIRECTORY, CUSTOM, ADMIN, SUPPORT, HISTORY, DEMO, ONBOARDING, SEO, CARE, WAITLIST })) {
  test(`${name}: all 8 languages, no more, no less`, () => {
    assert.deepEqual(Object.keys(table).sort(), [...LANGS].sort())
  })

  test(`${name}: every language has every key`, () => {
    const en = shape(table.en)
    for (const lang of LANGS) {
      const have = shape(table[lang])
      const missing = en.filter((k) => !have.includes(k))
      const extra = have.filter((k) => !en.includes(k))
      assert.deepEqual({ missing, extra }, { missing: [], extra: [] }, `${name}.${lang}`)
    }
  })
}

test('DIRECTORY: no empty strings, and functions return text', () => {
  const walk = (obj, path) => {
    for (const [k, v] of Object.entries(obj)) {
      const p = `${path}.${k}`
      if (typeof v === 'string') assert.ok(v.trim().length > 0, `${p} is empty`)
      else if (typeof v === 'function') {
        const out = v(...Array.from({ length: v.length }, (_, i) => (i === 0 ? 2 : 'x')))
        assert.equal(typeof out, 'string', `${p} must return text`)
        assert.ok(!out.includes('undefined'), `${p} printed "undefined"`)
      } else if (v && typeof v === 'object') walk(v, p)
    }
  }
  for (const lang of LANGS) walk(DIRECTORY[lang], lang)
})

test('CARE: texts keep their numbers and never print "undefined"', () => {
  const args = { dose: [3, 10], recorded: [6, 12, 7], weekLine: [2, 3], toDate: [2, 3, 67], targetThen: [90], painReported: [8] }
  for (const lang of LANGS) {
    for (const [k, a] of Object.entries(args)) {
      const out = CARE[lang][k](...a)
      for (const n of a) assert.ok(out.includes(String(n)), `${lang}.${k} lost ${n}: ${out}`)
      assert.ok(!out.includes('undefined'), `${lang}.${k}`)
    }
  }
})

test('DIRECTORY: every new server message is translated (errors.js)', async () => {
  const { translateError } = await import('./errors.js')
  const messages = [
    'Invalid profile details', 'Too long: title (max 60 characters)', 'Too long: bio (max 400 characters)',
    'The map link must start with https://', 'Years of experience must be a whole number from 0 to 60',
    'Unknown specialty', 'Choose up to 5 specialties', 'Choose 1 to 5 stars', 'Invalid rating',
    'Notes can be up to 500 characters', 'Upload a photo (JPG, PNG or WebP)', 'Choose up to 3 notes',
    'This note cannot be featured', 'Reasons can be up to 300 characters', 'You already reported this note',
    'Complete your public profile first', 'Choose 1, 3, 7, 14 or 30 days', 'You already have a featuring request waiting',
    'You can rate a physiotherapist after a session with them', 'You already rated this physiotherapist',
    'Price per day must be from 0 to 100 dollars', 'Slots per region must be a whole number from 1 to 50',
    'Days must be a whole number from 1 to 90', 'This physiotherapist is not visible to patients yet',
    'This placement has already ended',
  ]
  for (const lang of LANGS.filter((l) => l !== 'en')) {
    for (const m of messages) {
      const out = translateError(m, { err: DIRECTORY[lang].err })
      assert.ok(typeof out === 'string' && out !== m && !out.includes('undefined'), `${lang}: "${m}" -> ${out}`)
    }
  }
  assert.equal(translateError('Too long: bio (max 400 characters)', { err: DIRECTORY.fr.err }), 'Courte présentation : 400 caractères maximum')
})

test('DIRECTORY: every specialty from the server has a name in every language', async () => {
  const { SPECIALTIES } = await import('../../../backend/src/data/directory.js')
  for (const lang of LANGS) assert.deepEqual(Object.keys(DIRECTORY[lang].specialtyNames).sort(), [...SPECIALTIES].sort(), lang)
})

test('SUPPORT: no empty text, and the assistant server messages are translated', async () => {
  const { translateError } = await import('./errors.js')
  for (const lang of LANGS) {
    const t = SUPPORT[lang]
    for (const [k, v] of Object.entries(t)) if (typeof v === 'string') assert.ok(v.trim(), `${lang}.${k} is empty`)
    for (const k of ['aiSuggestPatient', 'aiSuggestPhysio']) assert.equal(t[k].length, 4, `${lang}.${k}`)
    assert.ok(!t.aiHello('').includes('undefined') && t.aiHello('Maria').includes('Maria'), lang)
    assert.ok(t.aiOpen('X').includes('X'), lang)
    for (const m of ['The assistant is not available right now', 'Invalid conversation', 'Write a message of 1 to 1000 characters']) {
      const out = translateError(m, { err: t.err })
      assert.ok(typeof out === 'string' && out !== m, `${lang}: "${m}" -> ${out}`)
    }
  }
})
