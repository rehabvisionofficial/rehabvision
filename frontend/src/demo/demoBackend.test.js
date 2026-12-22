import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DEMO_BLOCKED, freshState, handleDemoRequest } from './demoBackend.js'

const catalog = JSON.parse(readFileSync(new URL('../../../backend/src/data/rehabilitation_exercises_mediapipe.json', import.meta.url), 'utf8'))
function demo() {
  const ctx = { catalog, catalogIds: new Set(catalog.exercises.map((e) => e.id)), state: freshState(catalog), save() {}, physio: { name: 'Sample Physio' }, passThrough: () => { throw new Error('must not reach the network') } }
  return { ctx, call: (path, method = 'GET', body) => handleDemoRequest(path, { method, body }, ctx) }
}
const KARIM = '00000000000000000000d002'
const LINA = '00000000000000000000d001'

test('the sample data gives every page something to show', async () => {
  const { call } = demo()
  const o = await call('/physio/overview')
  assert.equal(o.counts.patients, 3)
  const by = Object.fromEntries(o.patients.map((p) => [p.name.split(' ')[0], p]))
  assert.equal(by.Lina.open, 0) // on track: nothing to review
  assert.ok(by.Karim.reasons.includes('pain') && by.Karim.unread === 1)
  assert.ok(by.Maria.reasons.includes('missed'))
})

test('high pain stays next to a later 0/10', async () => {
  const { call } = demo()
  const w = await call(`/physio/patients/${KARIM}/workspace`)
  assert.equal(w.sessions[0].painScore, 0)
  assert.equal(w.review.find((r) => r.reasons.includes('pain')).session.painScore, 8)
})

test('program -> patient -> review: one connected story, like the real app', async () => {
  const { ctx, call } = demo()
  const w = await call(`/physio/patients/${KARIM}/workspace`)
  const body = { exercises: w.programs[0].exercises.map((a) => ({ ...a, reps: 5 })), schedule: { type: 'weekly', perWeek: 2 } }
  const preview = await call(`/physio/patients/${KARIM}/program/preview`, 'POST', body)
  assert.ok(preview.changes.some((c) => c.field === 'reps' && c.from === 10 && c.to === 5))
  await assert.rejects(call(`/physio/patients/${KARIM}/program`, 'POST', { ...body, baseVersion: 0 }), { status: 409 })
  await assert.rejects(call(`/physio/patients/${KARIM}/program`, 'POST', { ...body, baseVersion: 1, exercises: body.exercises.map((a) => ({ ...a, clinicalClearance: false })) }), /clinical clearance/)
  await call(`/physio/patients/${KARIM}/program`, 'POST', { ...body, baseVersion: 1 })

  ctx.patientId = KARIM
  const plan = await call('/patient/plan')
  assert.equal(plan.current, 2)
  assert.equal(plan.planSeen, 1)
  assert.equal(JSON.stringify(plan).includes('"notes"'), false)
  const a = plan.programs.at(-1).exercises[0]
  const result = { clientId: 'demo-client-1', exerciseId: a.exerciseId, side: a.side, plan: a, programVersion: 2, reps: [{ peakAngle: 40, reachedTarget: false, t: 1 }], endReason: 'stopped' }
  const { session } = await call('/sessions', 'POST', result)
  assert.equal((await call('/sessions', 'POST', result)).session._id, session._id) // the same upload twice
  await call(`/sessions/${session._id}/report`, 'PATCH', { painScore: 9 })
  const item = (await call('/physio/review')).items.find((i) => i.session?._id === session._id && i.kind === 'session')
  assert.deepEqual(item.reasons.sort(), ['pain', 'stopped'])
  await call(`/physio/review/${item._id}`, 'POST', { action: 'handle' })
  assert.equal((await call('/physio/review?status=handled')).items.length, 1)
})

test('private notes are never in anything the patient view gets', async () => {
  const { ctx, call } = demo()
  await call(`/physio/patients/${LINA}/notes`, 'POST', { text: 'SECRET-NOTE' })
  ctx.patientId = LINA
  for (const path of ['/patient/plan', '/patient/messages', '/sessions/mine', '/reminders']) assert.equal(JSON.stringify(await call(path)).includes('SECRET-NOTE'), false, path)
})

test('templates and all measurable movements work; anything else is refused', async () => {
  const { call } = demo()
  assert.equal((await call('/physio/templates')).templates.length, 1)
  const { exercise } = await call('/custom-exercises', 'POST', { name: 'Fingers', movement: 'finger_flexion', source: 'mannequin', position: 'sitting', side: 'right', startAngle: 0, endAngle: 60, setup: 'Sit', steps: ['Close the hand'], lang: 'en' })
  assert.equal(exercise.measurement.joint, 'hand')
  await assert.rejects(call('/physio/billing', 'POST', {}), { message: DEMO_BLOCKED })
  await assert.rejects(call('/patient/plan'), { message: DEMO_BLOCKED }) // no patient view open
})
