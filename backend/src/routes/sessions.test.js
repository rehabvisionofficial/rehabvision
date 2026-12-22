// The patient's session history is read a page at a time (GET /api/sessions/mine).
// Run: cd backend && node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseHistoryQuery, parseReport, HISTORY_PAGE } from './sessions.js'

test('no query: first page of the default size', () => {
  assert.deepEqual(parseHistoryQuery({}), { pageSize: HISTORY_PAGE, before: null, filter: {} })
  assert.deepEqual(parseHistoryQuery(), { pageSize: HISTORY_PAGE, before: null, filter: {} })
})

test('before: a date to continue from', () => {
  const q = parseHistoryQuery({ before: '2026-12-01T10:00:00.000Z' })
  assert.equal(q.before.toISOString(), '2026-12-01T10:00:00.000Z')
})

test('filters: exercise, side and whole days', () => {
  assert.deepEqual(parseHistoryQuery({ exercise: 'heel_slide', side: 'left', from: '2026-12-01' }).filter, { exerciseId: 'heel_slide', side: 'left', range: { from: '2026-12-01', to: undefined } })
  for (const q of [{ exercise: { $ne: 1 } }, { side: 'up' }, { from: '2026-13-01' }]) assert.ok(parseHistoryQuery(q).error)
})

test('a report keeps "not answered" apart from 0', () => {
  assert.deepEqual(parseReport({ painScore: null }).set, {})
  assert.deepEqual(parseReport({ painScore: 0, note: '  ' }).set, { painScore: 0 })
  for (const b of [{ painScore: 11 }, { barrier: 'x' }, { note: 'x'.repeat(501) }, { difficulty: 3 }]) assert.ok(parseReport(b).error)
})

test('limit: 1 to 50 only', () => {
  assert.equal(parseHistoryQuery({ limit: '1' }).pageSize, 1)
  assert.equal(parseHistoryQuery({ limit: '50' }).pageSize, 50)
  for (const limit of ['0', '51', '-1', '2.5', 'abc', '', ['5'], { $gt: 1 }]) {
    assert.equal(parseHistoryQuery({ limit }).error, 'Invalid history page', JSON.stringify(limit))
  }
})

test('before: rejects non-dates and injection objects', () => {
  for (const before of ['not a date', { $gt: '' }, ['2026-01-01'], 'x'.repeat(41)]) {
    assert.equal(parseHistoryQuery({ before }).error, 'Invalid history page', JSON.stringify(before))
  }
})
