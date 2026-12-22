// Run: cd frontend && node --test src/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { choosePatients } from './patientList.js'

const p = (_id, name, extra = {}, exercises = [1]) => ({ _id, name, email: `${_id}@x.test`, exercises, summary: { state: 'due', recent: 0, lastActivity: null, ...extra } })
const list = [p('a', 'Zed', { recent: 2, lastActivity: '2026-12-20' }), p('b', 'Émile', { state: 'paused' }), p('c', 'adam', { lastActivity: '2026-12-01' }, [])]
const ids = (o) => choosePatients(list, o).map((x) => x._id).join('')

test('sorted by name without caring about case or accents', () => assert.equal(ids({ locale: 'en' }), 'cba'))
test('search looks in names and emails', () => { assert.equal(ids({ search: ' ZE ' }), 'a'); assert.equal(ids({ search: 'b@x' }), 'b') })
test('filters', () => {
  assert.equal(ids({ filter: 'plan' }), 'ba')
  assert.equal(ids({ filter: 'noplan' }), 'c')
  assert.equal(ids({ filter: 'paused' }), 'b')
  assert.equal(ids({ filter: 'recent' }), 'a')
  assert.equal(ids({ filter: 'review', counts: { c: 1 } }), 'c')
})
test('no activity comes last; most to review comes first', () => {
  assert.equal(ids({ sort: 'activity' }), 'acb')
  assert.equal(ids({ sort: 'review', counts: { a: 1, b: 3 } }), 'bac')
})
