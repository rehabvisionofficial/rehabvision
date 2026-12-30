// The connected workflow, through the real API and a stand-in database in memory:
// invite -> program -> results -> review -> reply. Run: npm run test:integration
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { startApi } from './harness.js'
import { addDays, localDate, weekday, weekStart, weekView, zonedInstant } from '../src/shared/schedule.js'

const TZ = 'Asia/Beirut'
let t
before(async () => { t = await startApi() })
after(async () => { await t?.stop() })

const knee = (o = {}) => ({ exerciseId: 'knee_flexion_heel_slide', side: 'left', startAngle: 10, targetAngle: 90, permittedMin: 0, permittedMax: 110, reps: 4, stopCriteria: 'Stop if you feel sharp pain', clinicalClearance: true, ...o })
const planOf = (a) => ({ startAngle: a.startAngle, targetAngle: a.targetAngle, permittedMin: a.permittedMin, permittedMax: a.permittedMax, reps: a.reps, ...(a.sets ? { sets: a.sets } : {}) })
const reps = (n, good = n, peak = 88) => Array.from({ length: n }, (_, i) => ({ peakAngle: peak, reachedTarget: i < good, t: 1000 * i }))
const result = (a, o = {}) => ({ clientId: randomUUID(), exerciseId: a.exerciseId, side: a.side, plan: planOf(a), reps: reps(a.reps), source: 'camera', endReason: 'finished', ...o })
const today = () => localDate(new Date(), TZ)
let known
const ids = async () => (known ??= (await t.anonymous('GET', '/exercises')).body.exercises.map((e) => e.id))
async function pair() {
  const [e1] = await ids()
  const physio = await t.person('physio', 'Test Physio')
  const patient = await t.person('patient', 'Test Patient')
  await t.link(physio, patient)
  const publish = (exercises, o = {}) => physio.api('POST', `/physio/patients/${patient.id}/program`, { exercises, schedule: { type: 'none' }, timeZone: TZ, baseVersion: 0, ...o })
  return { physio, patient, publish, ex: (o) => knee({ exerciseId: e1, ...o }) }
}

test('invites connect once; strangers see nothing', async () => {
  const { physio, patient } = await pair()
  const other = await t.person('physio', 'Other Physio')
  const stranger = await t.person('patient', 'Stranger')
  const used = (await physio.api('GET', '/physio/invites')).body.invites[0]
  assert.equal(used.state, 'used')
  assert.equal((await stranger.api('PUT', '/patient/physio', { code: used.code })).status, 404)
  assert.equal((await stranger.api('PUT', '/patient/physio', { code: 'AAAA-AAAA' })).status, 404)
  for (const [m, p, b] of [['GET', 'workspace'], ['GET', 'sessions'], ['GET', 'results?before=2030-01-01'], ['POST', 'messages', { text: 'hi', clientId: 'abcdefgh1' }], ['POST', 'notes', { text: 'x' }], ['POST', 'program', { exercises: [], baseVersion: 0 }], ['POST', 'program/preview', { exercises: [] }], ['POST', 'pause', {}], ['DELETE', 'pause']]) {
    assert.equal((await other.api(m, `/physio/patients/${patient.id}/${p}`, b)).status, 404, `${m} ${p}`)
  }
  assert.equal((await other.api('GET', '/physio/overview')).body.patients.length, 0)
  assert.equal((await patient.api('GET', '/physio/overview')).status, 403)
  assert.equal((await physio.api('GET', '/patient/plan')).status, 403)
  assert.equal((await t.anonymous('GET', '/patient/plan')).status, 401)
})

test('both sides read the same published program; clearance is required', async () => {
  const { physio, patient, publish, ex } = await pair()
  const a = ex({ sets: 3, restSec: 45, instructions: 'Slowly.', recognition: { strictness: 'lenient', holdSec: 2 } })
  assert.equal((await publish([{ ...a, clinicalClearance: false }])).status, 400)
  const { status, body } = await publish([a], { schedule: { type: 'days', days: [1, 3, 5] } })
  assert.equal(status, 201)
  const plan = (await patient.api('GET', '/patient/plan')).body
  const work = (await physio.api('GET', `/physio/patients/${patient.id}/workspace`)).body
  assert.deepEqual(plan.programs[0].exercises, work.programs[0].exercises)
  assert.deepEqual(plan.programs[0].schedule, { type: 'days', days: [1, 3, 5] })
  assert.ok(plan.programs[0].exercises[0].name && plan.programs[0].exercises[0].setup)
  assert.equal(body.program.version, 1)
  const me = (await patient.api('GET', '/auth/me')).body.user // what older app versions read
  assert.equal(me.exercises[0].sets, 3)
  assert.deepEqual(me.exercises[0].recognition, { strictness: 'lenient', holdSec: 2 })
  assert.deepEqual(plan.programs[0].exercises[0].recognition, { strictness: 'lenient', holdSec: 2 })
  assert.equal(me.exercises[0].targetAngle, 90)
})

test('a plan from before versions: no schedule is made up, and it survives the first change', async () => {
  const { physio, patient, publish, ex } = await pair()
  patient.user = await patient.user.constructor.findById(patient.id)
  patient.user.exercises = [ex()]
  await patient.user.save()
  const plan = (await patient.api('GET', '/patient/plan')).body
  assert.equal(plan.programs[0].version, 0)
  const w = weekView({ ...plan, tz: plan.timeZone })
  assert.deepEqual([w.goal, w.percent, w.next], [null, null, null])
  assert.equal((await publish([ex({ targetAngle: 85 })])).status, 201)
  const after = (await physio.api('GET', `/physio/patients/${patient.id}/workspace`)).body.programs
  assert.deepEqual(after.map((p) => [p.version, p.exercises[0].targetAngle]), [[1, 90], [2, 85]])
})

test('two of three this week; the same save sent again changes nothing', async () => {
  const { patient, publish, ex } = await pair()
  // The two days up to today are planned, and one still to come (or next week on a Sunday)
  const now = today()
  const day = weekday(now)
  const days = [...new Set([Math.max(1, day - 1), day, Math.min(7, day + 1)])]
  await publish([ex()], { schedule: { type: 'days', days } })
  // Published today, but the results may be from yesterday: make the version start last Monday
  const { default: Program } = await import('../src/models/Program.js')
  await Program.updateOne({ patient: patient.id }, { $set: { effectiveFrom: weekStart(now) } })
  const upload = result(ex(), { programVersion: 1 })
  const first = await patient.api('POST', '/sessions', upload)
  assert.equal(first.status, 201)
  const again = await Promise.all([1, 2, 3].map(() => patient.api('POST', '/sessions', upload)))
  assert.ok(again.every((r) => r.status === 200 && r.body.session._id === first.body.session._id))
  if (day > 1) await patient.api('POST', '/sessions', result(ex(), { programVersion: 1, performedAt: zonedInstant(addDays(now, -1), '12:00', TZ) }))
  const plan = (await patient.api('GET', '/patient/plan')).body
  assert.equal(plan.sessions.length, day > 1 ? 2 : 1)
  const w = weekView({ ...plan, tz: plan.timeZone })
  assert.equal(w.goal, days.length)
  assert.equal(w.completed, day > 1 ? 2 : 1)
  assert.equal(w.percent, 100)
})

test('simultaneous uploads with one id store one result', async () => {
  const { patient, publish, ex } = await pair()
  await publish([ex()])
  const upload = result(ex(), { programVersion: 1 })
  const all = await Promise.all(Array.from({ length: 6 }, () => patient.api('POST', '/sessions', upload)))
  assert.equal(new Set(all.map((r) => r.body.session._id)).size, 1)
  assert.equal(all.filter((r) => r.status === 201).length, 1)
})

test('a stop with pain, then a calmer exercise: the first report stays, gets a reply, and notes stay private', async () => {
  const { physio, patient, publish, ex } = await pair()
  const e2 = (await ids())[1]
  const [a, b] = [ex(), knee({ exerciseId: e2, side: 'right' })]
  await publish([a, b], { schedule: { type: 'weekly', perWeek: 3 } })
  const t0 = Date.now() - 120000
  const stop = (await patient.api('POST', '/sessions', result(a, { programVersion: 1, reps: [], endReason: 'stopped', performedAt: new Date(t0) }))).body.session
  assert.equal((await patient.api('PATCH', `/sessions/${stop._id}/report`, { painScore: 8, note: 'It hurt behind the knee' })).status, 200)
  await patient.api('POST', '/sessions', result(b, { programVersion: 1, painScore: 0, performedAt: new Date(t0 + 60000) }))

  let items = (await physio.api('GET', '/physio/review')).body.items
  assert.equal(items.length, 1)
  assert.deepEqual([items[0].session._id, items[0].session.painScore, items[0].status], [stop._id, 8, 'new'])
  assert.deepEqual([...items[0].reasons].sort(), ['pain', 'question', 'stopped'])
  assert.equal(items[0].session.side, 'left')
  assert.ok(items[0].session.exerciseName)

  // Opening changes nothing; acknowledging does, and is written down once
  await physio.api('GET', `/physio/patients/${patient.id}/workspace`)
  items = (await physio.api('GET', '/physio/review')).body.items
  assert.equal(items[0].status, 'new')
  await Promise.all([1, 2].map(() => physio.api('POST', `/physio/review/${items[0]._id}`, { action: 'acknowledge' })))
  items = (await physio.api('GET', '/physio/review')).body.items
  assert.deepEqual([items[0].status, items[0].history.length, items[0].history[0].byName], ['acknowledged', 1, 'Test Physio'])

  const text = 'Rest today. We will look at it together on Thursday.'
  const send = { text, session: stop._id, clientId: randomUUID() }
  await physio.api('POST', `/physio/patients/${patient.id}/messages`, send)
  await physio.api('POST', `/physio/patients/${patient.id}/messages`, send) // retry
  await physio.api('POST', `/physio/patients/${patient.id}/notes`, { text: 'PRIVATE-NOTE-MARKER' })
  const plan = await patient.api('GET', '/patient/plan')
  assert.equal(plan.body.unread, 1)
  const box = await patient.api('GET', '/patient/messages')
  assert.deepEqual(box.body.messages.map((m) => [m.text, m.authorName, m.session]), [[text, 'Test Physio', stop._id]])
  const seen = [plan, box, await patient.api('GET', '/auth/me'), await patient.api('GET', '/sessions/mine'), await patient.api('GET', '/reminders')]
  assert.ok(!JSON.stringify(seen).includes('PRIVATE-NOTE-MARKER'))
  assert.equal((await patient.api('GET', `/physio/patients/${patient.id}/workspace`)).status, 403)
  // After a stop the day is a stop: nothing asks for more
  const w = weekView({ ...plan.body, tz: TZ })
  assert.equal(w.days.find((d) => d.date === today()).status, 'stopped')
  assert.ok((await patient.api('GET', '/reminders')).body.items.every((i) => i.kind !== 'routine'))

  // Handled, then a new report on the same result opens it again
  await physio.api('POST', `/physio/review/${items[0]._id}`, { action: 'handle' })
  assert.equal((await physio.api('GET', '/physio/review')).body.items.length, 0)
  await patient.api('PATCH', `/sessions/${stop._id}/report`, { incident: 'My knee is swollen' })
  assert.equal((await physio.api('GET', '/physio/review')).body.items[0].status, 'new')
})

test('changing the target keeps old results; stale editors are refused', async () => {
  const { physio, patient, publish, ex } = await pair()
  await publish([ex()])
  await patient.api('POST', '/sessions', result(ex(), { programVersion: 1 }))
  const preview = (await physio.api('POST', `/physio/patients/${patient.id}/program/preview`, { exercises: [ex({ targetAngle: 85 })], timeZone: TZ })).body
  assert.deepEqual(preview.changes.map((c) => [c.field, c.from, c.to]), [['targetAngle', 90, 85]])
  assert.equal((await publish([ex({ targetAngle: 85 })], { baseVersion: 1 })).status, 201)
  const stale = await publish([ex({ targetAngle: 70 })], { baseVersion: 1 })
  assert.deepEqual([stale.status, stale.body.version], [409, 2])
  // Two editors at once: one wins, the other is told
  const race = await Promise.all([80, 81].map((v) => publish([ex({ targetAngle: v })], { baseVersion: 2 })))
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409])
  // A result saved offline under version 1 still belongs to version 1
  const late = (await patient.api('POST', '/sessions', result(ex(), { programVersion: 1 }))).body.session
  assert.deepEqual([late.programVersion, late.plan.targetAngle], [1, 90])
  // The other side is a different exercise
  const side = (await physio.api('POST', `/physio/patients/${patient.id}/program/preview`, { exercises: [ex({ side: 'right' })], timeZone: TZ })).body
  assert.deepEqual(side.changes.map((c) => c.type), ['added', 'removed'])
  // An old app version saving the plan keeps what it doesn't know about
  await publish([ex({ sets: 2 })], { baseVersion: 3, schedule: { type: 'weekly', perWeek: 2 } })
  await physio.api('PUT', `/physio/patients/${patient.id}/exercises`, { exercises: [ex({ reps: 9 })] })
  const last = (await patient.api('GET', '/patient/plan')).body.programs.at(-1)
  assert.deepEqual([last.version, last.exercises[0].reps, last.exercises[0].sets, last.schedule.perWeek], [5, 9, 2, 2])
})

test('renamed and deleted custom exercises keep their old name in old results', async () => {
  const { physio, patient, publish } = await pair()
  const custom = { name: 'Arm and knee raises', movement: 'knee_flexion', source: 'mannequin', position: 'standing', side: 'left', startAngle: 10, endAngle: 80, setup: 'Stand', steps: ['Lift'], camera: '', equipment: '', holdSeconds: 0, defaultReps: 5, lang: 'en', pose: null }
  const made = await physio.api('POST', '/custom-exercises', custom)
  assert.equal(made.status, 201, JSON.stringify(made.body))
  const id = made.body.exercise.id
  const a = knee({ exerciseId: id, targetAngle: 80 })
  await publish([a])
  await patient.api('POST', '/sessions', result(a, { programVersion: 1 }))
  // A record from before names were stored
  const { default: Session } = await import('../src/models/Session.js')
  await Session.create({ patient: patient.id, physio: physio.id, exerciseId: id, side: 'left', plan: planOf(a), reps: reps(2), totalReps: 2, goodReps: 2 })
  const raw = id.replace('custom:', '')
  await physio.api('PUT', `/custom-exercises/${raw}`, { ...custom, name: 'New name' })
  const names = async () => (await patient.api('GET', '/sessions/mine')).body.sessions.map((s) => s.exerciseName)
  assert.deepEqual(await names(), ['Arm and knee raises', 'Arm and knee raises'])
  assert.equal((await patient.api('GET', '/patient/plan')).body.programs[0].exercises[0].name, 'Arm and knee raises')
  assert.equal((await physio.api('DELETE', `/custom-exercises/${raw}`)).status, 400) // still assigned
  await publish([], { baseVersion: 1 })
  assert.equal((await physio.api('DELETE', `/custom-exercises/${raw}`)).status, 200)
  assert.deepEqual(await names(), ['Arm and knee raises', 'Arm and knee raises'])
  assert.equal((await physio.api('GET', `/physio/patients/${patient.id}/workspace`)).body.sessions[0].exerciseName, 'Arm and knee raises')
  // Results done offline before it was deleted are still accepted
  assert.equal((await patient.api('POST', '/sessions', result(a, { programVersion: 1 }))).status, 201)
})

test('12 recorded for 6 planned, an old 0/0, late uploads and logging by hand', async () => {
  const { physio, patient, publish, ex } = await pair()
  const a = ex({ reps: 6 })
  const b = knee({ exerciseId: (await ids())[1], allowSelfReport: true })
  await publish([a, b])
  const twelve = (await patient.api('POST', '/sessions', result(a, { programVersion: 1, reps: reps(12, 7, 78) }))).body.session
  assert.deepEqual([twelve.plan.reps, twelve.totalReps, twelve.goodReps], [6, 12, 7])
  assert.equal((await patient.api('POST', '/sessions', result(a, { reps: [] }))).status, 400)
  assert.equal((await patient.api('POST', '/sessions', result(a, { programVersion: 1, reps: [], source: 'self_report' }))).status, 400) // not allowed for this one
  assert.equal((await patient.api('POST', '/sessions', result(b, { programVersion: 1, source: 'self_report' }))).status, 400) // no camera numbers
  const hand = (await patient.api('POST', '/sessions', result(b, { programVersion: 1, reps: [], source: 'self_report', trackingGaps: 3 }))).body.session
  assert.deepEqual([hand.source, hand.totalReps, hand.trackingGaps], ['self_report', 0, undefined])
  const { default: Session } = await import('../src/models/Session.js')
  await Session.create({ patient: patient.id, physio: physio.id, exerciseId: a.exerciseId, side: 'left', plan: planOf(a), reps: [], totalReps: 0, goodReps: 0, painScore: 0, performedAt: new Date(Date.now() - 864e5) })
  // Arrives last, was done first
  const early = await patient.api('POST', '/sessions', result(a, { programVersion: 1, performedAt: new Date(Date.now() - 3 * 864e5) }))
  assert.equal(early.body.session.occurrence, localDate(Date.now() - 3 * 864e5, TZ))
  const mine = (await patient.api('GET', '/sessions/mine')).body.sessions
  const theirs = (await physio.api('GET', `/physio/patients/${patient.id}/workspace`)).body.sessions
  const facts = (s) => [s._id, s.plan.reps, s.totalReps, s.goodReps, s.exerciseName, s.side, s.performedAt]
  assert.deepEqual(mine.map(facts), theirs.map(facts))
  assert.equal(mine.at(-1)._id, early.body.session._id)
  const filtered = (await patient.api('GET', `/sessions/mine?exercise=${b.exerciseId}`)).body.sessions
  assert.deepEqual(filtered.map((s) => s.source), ['self_report'])
})

test('a break stops the plan; disconnecting stops messages and access on both sides', async () => {
  const { physio, patient, publish, ex } = await pair()
  await publish([ex()], { schedule: { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] } })
  assert.ok((await patient.api('GET', '/reminders')).body.items.some((i) => i.kind === 'routine'))
  assert.equal((await physio.api('POST', `/physio/patients/${patient.id}/pause`, { until: addDays(today(), 3) })).status, 200)
  let plan = (await patient.api('GET', '/patient/plan')).body
  assert.equal(weekView({ ...plan, tz: TZ }).days.find((d) => d.date === today()).status, 'paused')
  assert.ok((await patient.api('GET', '/reminders')).body.items.every((i) => i.kind !== 'routine'))
  await physio.api('DELETE', `/physio/patients/${patient.id}/pause`)
  plan = (await patient.api('GET', '/patient/plan')).body
  assert.equal(weekView({ ...plan, tz: TZ }).days.find((d) => d.date === today()).status, 'due')

  const q = await patient.api('POST', '/patient/messages', { text: 'Is swelling normal?', clientId: randomUUID() })
  assert.equal(q.status, 201)
  assert.equal((await physio.api('GET', '/physio/review')).body.items.filter((i) => i.kind === 'message').length, 1)
  const note = (await physio.api('POST', `/physio/patients/${patient.id}/notes`, { text: 'n' })).body.note
  await patient.api('DELETE', '/patient/physio')
  assert.equal((await physio.api('GET', `/physio/patients/${patient.id}/workspace`)).status, 404)
  assert.equal((await physio.api('POST', `/physio/patients/${patient.id}/messages`, { text: 'x', clientId: randomUUID() })).status, 404)
  assert.equal((await physio.api('PUT', `/physio/notes/${note._id}`, { text: 'y' })).status, 404)
  assert.equal((await physio.api('GET', '/physio/review')).body.items.length, 0)
  assert.equal((await patient.api('POST', '/patient/messages', { text: 'x', clientId: randomUUID() })).status, 403)
  assert.equal((await patient.api('GET', '/patient/messages')).body.messages.length, 1) // still readable
  plan = (await patient.api('GET', '/patient/plan')).body
  assert.deepEqual([plan.programs, plan.current], [[], null])
  assert.deepEqual((await patient.api('GET', '/reminders')).body.items, [])
  // Connecting again starts empty, and version numbers go on
  await t.link(physio, patient)
  assert.deepEqual((await patient.api('GET', '/patient/plan')).body.programs, [])
  assert.equal((await publish([ex()])).body.program.version, 2)
})

test('templates hold no patient details or clearance, and never change a program', async () => {
  const { physio, patient, publish, ex } = await pair()
  const made = (await physio.api('POST', '/physio/templates', { name: 'Knee week 1', exercises: [ex({ patient: 'x', name: 'x' })], schedule: { type: 'days', days: [1], endDate: '2030-01-01' } })).body.template
  assert.deepEqual(Object.keys(made.exercises[0]).filter((k) => ['clinicalClearance', 'patient', 'name'].includes(k)), [])
  assert.deepEqual(made.schedule, { type: 'days', days: [1] })
  await publish([ex()])
  await physio.api('PUT', `/physio/templates/${made._id}`, { name: 'Knee week 1', exercises: [ex({ targetAngle: 60 })], schedule: { type: 'none' } })
  assert.equal((await patient.api('GET', '/patient/plan')).body.programs[0].exercises[0].targetAngle, 90)
  const other = await t.person('physio', 'Other')
  assert.equal((await other.api('GET', '/physio/templates')).body.templates.length, 0)
  assert.equal((await other.api('DELETE', `/physio/templates/${made._id}`)).status, 404)
})

test('reminders: sent once with two workers, rechecked, retried, and expired devices removed', async () => {
  const { runReminders } = await import('../src/data/reminders.js')
  const { default: PushDevice } = await import('../src/models/PushDevice.js')
  const { patient, publish, ex } = await pair()
  await publish([ex()], { schedule: { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] } })
  const time = '12:00'
  const day = today()
  const at = (hm) => () => zonedInstant(day, hm, TZ)
  await patient.api('PUT', '/reminders', { push: true, time, timeZone: TZ, replies: false, quietFrom: '22:00', quietTo: '07:00' })
  // Not configured here: a browser can't even be added
  assert.equal((await patient.api('POST', '/reminders/devices', { subscription: {} })).status, 503)
  const device = (n, seen) => PushDevice.create({ user: patient.id, endpointHash: `h${patient.id}${n}`, endpoint: `https://fcm.googleapis.com/${n}`, keys: { p256dh: 'x', auth: 'y' }, label: n, lastSeenAt: seen })
  await device('old', new Date(1)); await device('gone', new Date())
  const calls = []
  const send = async (d, payload) => {
    calls.push([d.endpoint.split('/').at(-1), JSON.stringify(payload)])
    if (d.endpoint.endsWith('gone')) throw Object.assign(new Error('gone'), { statusCode: 410 })
  }
  assert.deepEqual(await Promise.all([1, 2, 3].map(() => runReminders({ now: at('12:01'), send }))).then((r) => r.reduce((a, b) => a + b)), 1)
  assert.deepEqual(calls.map((c) => c[0]), ['gone', 'old'])
  assert.ok(!calls[1][1].includes('Test') && !calls[1][1].includes(ex().exerciseId))
  assert.equal(await PushDevice.countDocuments({ user: patient.id }), 1)
  await runReminders({ now: at('12:06'), send })
  assert.equal(calls.length, 2)

  // A temporary failure is tried again later, then given up
  const two = await pair()
  await two.publish([ex()], { schedule: { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] } })
  await two.patient.api('PUT', '/reminders', { push: true, time, timeZone: TZ, replies: false })
  await PushDevice.create({ user: two.patient.id, endpointHash: `f${two.patient.id}`, endpoint: 'https://fcm.googleapis.com/f', keys: { p256dh: 'x', auth: 'y' } })
  let tries = 0
  const fail = async () => { tries += 1; throw Object.assign(new Error('busy'), { statusCode: 503 }) }
  for (const hm of ['12:00', '12:02', '12:06', '12:10', '12:30', '13:30']) await runReminders({ now: at(hm), send: fail })
  assert.equal(tries, 3)
  // Finished in the meantime: not sent
  const three = await pair()
  await three.publish([ex()], { schedule: { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] } })
  await three.patient.api('PUT', '/reminders', { push: true, time, timeZone: TZ, replies: false })
  await three.patient.api('POST', '/sessions', result(ex(), { programVersion: 1 }))
  let n = 0
  await runReminders({ now: at('12:01'), send: async () => { n += 1 } })
  assert.equal(n, 0)
})

test('30 patients: one request each for the dashboard and the list', async () => {
  const physio = await t.person('physio', 'Busy Physio')
  const patients = await Promise.all(Array.from({ length: 30 }, (_, i) => t.person('patient', `Patient ${String(i + 1).padStart(2, '0')}`, { physio: physio.id })))
  const [e1] = await ids()
  await Promise.all(patients.map((p, i) => i % 3 === 0 && physio.api('POST', `/physio/patients/${p.id}/program`, { exercises: [knee({ exerciseId: e1 })], schedule: { type: 'weekly', perWeek: 2 }, timeZone: TZ, baseVersion: 0 })))
  await patients[0].api('POST', '/sessions', result(knee({ exerciseId: e1 }), { programVersion: 1, painScore: 9 }))
  const began = Date.now()
  const o = (await physio.api('GET', '/physio/overview')).body
  assert.ok(Date.now() - began < 2000)
  assert.deepEqual([o.patients.length, o.counts.patients, o.counts.reviews, o.counts.recentSessions], [30, 30, 1, 1])
  assert.deepEqual(o.patients[0].reasons, ['pain'])
})

test('older results: all of the patient’s time with this physio, but from before only what is in the 50 newest', async () => {
  const { default: Session } = await import('../src/models/Session.js')
  const { physio, patient, ex } = await pair()
  const at = (n) => new Date(Date.now() - n * 3600 * 1000) // n hours ago
  const add = (n, owner) => ({ patient: patient.id, physio: owner, exerciseId: ex().exerciseId, side: 'left', reps: [], plan: planOf(ex()), performedAt: at(n) })
  const count = async () => {
    let page = (await physio.api('GET', `/physio/patients/${patient.id}/workspace`)).body
    const all = [...page.sessions]
    while (page.more) {
      page = (await physio.api('GET', `/physio/patients/${patient.id}/results?before=${page.sessions.at(-1).performedAt}`)).body
      all.push(...page.sessions)
    }
    return all.length
  }
  await Session.create(Array.from({ length: 60 }, (_, i) => add(500 + i, null))) // before they were connected
  assert.equal(await count(), 50)
  await Session.create(Array.from({ length: 30 }, (_, i) => add(100 + i, physio.id)))
  assert.equal(await count(), 50) // 30 with this physio + the 20 newest from before
  await Session.create(Array.from({ length: 110 }, (_, i) => add(200 + i, physio.id)))
  assert.equal(await count(), 140) // only their own time together
})

test('changes are compared with what the patient follows, not with a version that starts later', async () => {
  const { physio, patient, publish, ex } = await pair()
  await publish([ex()])
  await publish([ex({ reps: 6 })], { baseVersion: 1, effectiveFrom: addDays(today(), 10) })
  const third = await publish([ex({ reps: 8 })], { baseVersion: 2 })
  assert.deepEqual(third.body.program.changes.map((x) => [x.field, x.from, x.to]), [['reps', 4, 8]])
  // Many requests at once on the day a version starts: none fails, and older apps see the new one
  const { default: User } = await import('../src/models/User.js')
  await User.updateOne({ _id: patient.id }, { $set: { exercises: [] } })
  const all = await Promise.all(Array.from({ length: 8 }, (_, i) => patient.api('GET', i % 2 ? '/patient/plan' : '/auth/me')))
  assert.deepEqual([...new Set(all.map((r) => r.status))], [200])
  assert.deepEqual((await patient.api('GET', '/auth/me')).body.user.exercises.map((a) => a.reps), [8])
  // An older app version, still open during a break, gets nothing to start
  await physio.api('POST', `/physio/patients/${patient.id}/pause`, {})
  assert.deepEqual((await patient.api('GET', '/auth/me')).body.user.exercises, [])
  await physio.api('DELETE', `/physio/patients/${patient.id}/pause`)
  assert.equal((await patient.api('GET', '/auth/me')).body.user.exercises.length, 1)
})

test('a handled “nothing recorded” comes back for another day, never for the same one', async () => {
  const { default: Program } = await import('../src/models/Program.js')
  const { default: ReviewItem } = await import('../src/models/ReviewItem.js')
  const { syncReviews } = await import('../src/data/reviews.js')
  const { patient, publish, ex } = await pair()
  await publish([ex()], { schedule: { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] } })
  const monday = addDays(weekStart(today()), 7)
  await Program.updateOne({ patient: patient.id }, { $set: { effectiveFrom: monday } })
  const { default: User } = await import('../src/models/User.js')
  const me = await User.findOne({ _id: (await User.findById(patient.id)).physio })
  const on = (n) => syncReviews(me, { now: zonedInstant(addDays(monday, n), '12:00', TZ) })
  const items = async () => (await ReviewItem.find({ patient: patient.id, kind: 'period' }).lean()).filter((i) => i.reasons.includes('missed')).sort((a, b) => a.key.localeCompare(b.key))
  await on(1)
  let [item] = await items()
  assert.deepEqual([item.status, item.data.dates.length], ['new', 1])
  await ReviewItem.updateOne({ _id: item._id }, { $set: { status: 'handled' } })
  await on(1)
  assert.equal((await items())[0].status, 'handled') // nothing new
  await on(3)
  ;[item] = await items()
  assert.deepEqual([item.status, item.data.dates.length], ['new', 3])
  await ReviewItem.updateOne({ _id: item._id }, { $set: { status: 'handled' } })
  await on(6)
  await ReviewItem.updateOne({ _id: item._id }, { $set: { status: 'handled' } })
  await on(8) // the next week: only the days nobody was told about
  const both = await items()
  assert.deepEqual([both.length, both[0].status, both[1].data.dates], [2, 'handled', [addDays(monday, 6), addDays(monday, 7)]])
})

test('“seen” covers what was on the screen; the digest leaves out patients who left', async () => {
  const { loadState } = await import('../src/data/reminders.js')
  const { default: User } = await import('../src/models/User.js')
  const { physio, patient } = await pair()
  const say = (text) => physio.api('POST', `/physio/patients/${patient.id}/messages`, { text, clientId: randomUUID() })
  const first = (await say('one')).body.message
  await new Promise((r) => setTimeout(r, 5))
  await say('two')
  const unread = async () => (await patient.api('GET', '/patient/plan')).body.unread
  await patient.api('PUT', '/patient/messages/seen', { upTo: first.sentAt })
  assert.equal(await unread(), 1)
  await patient.api('PUT', '/patient/messages/seen')
  assert.equal(await unread(), 0)

  await patient.api('POST', '/patient/messages', { text: 'A question', clientId: randomUUID() })
  const me = await User.findOne({ _id: (await User.findById(patient.id)).physio })
  assert.equal((await loadState(me)).reviews, 1)
  await patient.api('DELETE', '/patient/physio')
  assert.equal((await loadState(me)).reviews, 0)
})

test('a jumping jack made from several joints: assigned, done with both sides, and kept in the result', async () => {
  const { physio, patient, publish } = await pair()
  const joints = ['right', 'left'].flatMap((side) => [{ movement: 'shoulder_elevation', side, start: 22, end: 160, how: 'line' }, { movement: 'hip_abduction', side, start: 5, end: 25, how: 'line' }])
  const custom = { name: 'Jumping jack', movement: 'shoulder_elevation', source: 'mannequin', position: 'standing', side: 'both', startAngle: 22, endAngle: 160, setup: 'Stand', steps: ['Jump'], camera: '', equipment: '', holdSeconds: 0, defaultReps: 5, lang: 'en', motion: { joints },
    pose: { view: 'front', side: 'r', frames: [{ rShoulderAbd: 10, lShoulderAbd: 10 }, { rShoulderAbd: 150, lShoulderAbd: 150 }], times: { move: [0, 0.5], hold: [0, 0], back: 0.5 } } }
  const made = await physio.api('POST', '/custom-exercises', custom)
  assert.equal(made.status, 201, JSON.stringify(made.body))
  assert.deepEqual(made.body.exercise.motion, { joints })
  assert.deepEqual(made.body.exercise.pose.times, custom.pose.times)
  for (const bad of [{ motion: { joints: joints.slice(0, 2) } }, { motion: { joints: 'x' } }, { side: 'middle' }, { pose: { ...custom.pose, times: { move: [0], hold: [0, 0], back: 0.5 } } }]) assert.equal((await physio.api('POST', '/custom-exercises', { ...custom, ...bad })).status, 400, JSON.stringify(bad))
  const a = knee({ exerciseId: made.body.exercise.id, side: 'both', startAngle: 22, targetAngle: 150, permittedMax: 175 })
  assert.equal((await publish([a])).status, 201)
  const item = (await patient.api('GET', '/patient/plan')).body.programs[0].exercises[0]
  assert.deepEqual([item.side, item.rhythm, item.motion, item.madeSide], ['both', undefined, { joints }, 'both'])
  assert.deepEqual((await patient.api('GET', '/custom-exercises')).body.exercises[0].motion, { joints })
  const two = reps(4, 4, 150).map((r) => ({ ...r, sides: { left: 150, right: 158 } }))
  assert.equal((await patient.api('POST', '/sessions', result(a, { programVersion: 1, reps: two }))).status, 201)
  const saved = (await physio.api('GET', `/physio/patients/${patient.id}/workspace`)).body.sessions[0]
  assert.equal(saved.side, 'both')
  assert.deepEqual(saved.reps[0].sides, { left: 150, right: 158 })
  assert.equal((await patient.api('POST', '/sessions', result(a, { programVersion: 1, reps: two.map((r) => ({ ...r, sides: { left: 999, right: 1 } })) }))).status, 400)
})

test('right and left in turns: kept in the plan, the older copy and the result; one side alone as before', async () => {
  const { patient, publish } = await pair()
  const curl = (o) => knee({ exerciseId: 'standing_bicep_curl', ...o })
  assert.equal((await publish([curl({ side: 'both', rhythm: 'alternating' }), knee({ exerciseId: 'mini_squat', side: 'left', targetAngle: 60 })])).status, 201)
  const items = (await patient.api('GET', '/patient/plan')).body.programs[0].exercises
  assert.deepEqual(items.map((x) => [x.side, x.rhythm]), [['both', 'alternating'], ['left', undefined]])
  const me = (await patient.api('GET', '/auth/me')).body.user.exercises
  assert.deepEqual(me.map((x) => [x.side, x.rhythm]), [['both', 'alternating'], ['left', undefined]])
  assert.equal((await publish([knee({ exerciseId: 'mini_squat', side: 'both', rhythm: 'alternating' })], { baseVersion: 1 })).status, 400)
  const sent = await patient.api('POST', '/sessions', result(curl({ side: 'both' }), { programVersion: 1, rhythm: 'alternating' }))
  assert.equal(sent.status, 201)
  assert.equal(sent.body.session.rhythm, 'alternating')
  assert.equal((await patient.api('POST', '/sessions', result(curl({ side: 'left' }), { programVersion: 1, rhythm: 'alternating' }))).status, 400)
})
