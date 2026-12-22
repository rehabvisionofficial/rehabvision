import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tipFor, tipTable } from './tipMatch.js'
import { DEMO } from '../i18n/demo.js'

const labels = {
  tabPatients: 'Patients', tabCustom: 'My exercises', demoTabPatientView: 'Patient view',
  removePatient: 'Remove patient', care: { editProgram: 'Edit program', begin: 'Get ready', tabs: { results: 'Results' }, ed: { add: 'Add exercise', review: 'Review and publish' } }, refreshList: 'Refresh list',
  invCreate: 'Create invite', cxCreate: 'Create an exercise',
  cxTry: 'Try it with my camera', cxRequest: 'Suggest for the catalog',
}

test('demo tips: each button label finds its own tip', () => {
  const table = tipTable(labels)
  assert.equal(table.length, 14)
  for (const [label, key] of table) assert.equal(tipFor(table, label), key, label)
  assert.equal(tipFor(table, '  Edit program\n '), 'editExercises') // whitespace from icons/markup
  assert.equal(tipFor(table, 'Patients 3'), 'tabPatients')               // a tab with a badge
  assert.equal(tipFor(table, 'Patient view'), 'tabPatientView')          // not "Patients"
  assert.equal(tipFor(table, ''), null)
  assert.equal(tipFor(table, 'Something else'), null)
  assert.deepEqual(tipTable({ ...labels, cxTry: undefined }).map(([, k]) => k).includes('tryCamera'), false)
})

test('demo tips: every language has a tip for every matched button', () => {
  const keys = tipTable(labels).map(([, k]) => k)
  for (const [lang, d] of Object.entries(DEMO)) {
    for (const k of [...keys, 'welcome']) assert.equal(typeof d.tips[k], 'string', `${lang}.${k}`)
  }
})
