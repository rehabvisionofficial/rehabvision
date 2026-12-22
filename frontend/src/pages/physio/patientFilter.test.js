import { test } from 'node:test'
import assert from 'node:assert/strict'
import { patientsShown } from './patientFilter.js'

const now = Date.parse('2026-03-10T12:00:00Z')
const p = (name, o = {}) => ({ name, email: `${name.toLowerCase()}@example.test`, exercises: 1, open: 0, unread: 0, reasons: [], lastActivity: null, ...o })
const list = [p('Zed'), p('Amy', { open: 1, reasons: ['missed'], lastActivity: '2026-03-01T00:00:00Z' }), p('Bea', { open: 2, reasons: ['pain', 'missed'], lastActivity: '2026-03-09T00:00:00Z' }), p('Cy', { exercises: 0, unread: 1 })]
const names = (o) => patientsShown(list, o, { now, locale: 'en' }).map((x) => x.name).join()

test('to review first: the most urgent reason on top, then an unread message, then by name', () => assert.equal(names({}), 'Bea,Amy,Cy,Zed'))
test('other orders', () => { assert.equal(names({ sort: 'name' }), 'Amy,Bea,Cy,Zed'); assert.equal(names({ sort: 'activity' }), 'Bea,Amy,Cy,Zed') })
test('filters and search', () => {
  assert.equal(names({ filter: 'review' }), 'Bea,Amy,Cy')
  assert.equal(names({ filter: 'noplan' }), 'Cy')
  assert.equal(names({ filter: 'recent' }), 'Bea')
  assert.equal(names({ query: ' ZED@ ' }), 'Zed')
})
