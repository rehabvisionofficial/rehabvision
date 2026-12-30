import { test } from 'node:test'
import assert from 'node:assert/strict'
import { composeWaitlistEmail, WAITLIST_EMAIL_LANGS } from './waitlistMail.js'
import { APP_LANGS } from '../routes/auth.js'

process.env.JWT_SECRET ??= 'test-only'

test('the waitlist email: every language, with the region, both links and a safe name', () => {
  assert.deepEqual([...WAITLIST_EMAIL_LANGS].sort(), [...APP_LANGS].sort())
  for (const lang of WAITLIST_EMAIL_LANGS) {
    const m = composeWaitlistEmail({ _id: 'a'.repeat(24), name: 'Rita <b>', email: 'rita@example.com', lang, region: 'beirut' })
    assert.equal(m.to, 'rita@example.com')
    for (const body of [m.text, m.html]) assert.ok(body.includes('/physios?region=beirut') && body.includes(`/waitlist?leave=${'a'.repeat(24)}.`), lang)
    assert.doesNotMatch(m.subject + m.text + m.html, /undefined/, lang)
    assert.doesNotMatch(m.html, /<b>/)
  }
})
