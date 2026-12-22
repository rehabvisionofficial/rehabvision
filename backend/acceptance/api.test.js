// =============================================================================
// api.test.js — the whole patient ↔ physio loop against a real (local, throwaway)
// database, over HTTP. Emails, push and payments are off or pretend.
//   MONGO_URI=mongodb://127.0.0.1:27117 MONGO_DB_NAME=rv2-test npm run acceptance
// Skipped by a plain `npm test` run without those settings.
// =============================================================================

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { IDS, SEED_PASSWORD, assertDisposable, seed } from './seed.js'

const { MONGO_URI, MONGO_DB_NAME } = process.env
let ready = true
try { assertDisposable(MONGO_URI, MONGO_DB_NAME) } catch { ready = false }
const run = (name, fn) => test(name, { skip: !ready && 'needs a local rv2- database' }, fn)

let server, base, models, reminders
const tokens = {}
const call = async (who, method, path, body) => {
  const res = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tokens[who] && { Authorization: `Bearer ${tokens[who]}` }) }, body: body && JSON.stringify(body) })
  return { status: res.status, body: await res.json().catch(() => null) }
}
const ok = async (...args) => { const r = await call(...args); assert.ok(r.status < 300, `${args.slice(0, 3).join(' ')} -> ${r.status} ${JSON.stringify(r.body)}`); return r.body }
const heel = { exerciseId: 'supine_heel_slide', side: 'right', startAngle: 15, targetAngle: 90, permittedMin: 0, permittedMax: 100, reps: 6, stopCriteria: 'Stop if you feel pain', clinicalClearance: true }
const planOf = ({ startAngle, targetAngle, permittedMin, permittedMax, reps, sets }) => ({ startAngle, targetAngle, permittedMin, permittedMax, reps, ...(sets && { sets }) })
const result = (a, peaks, at, over = {}) => ({
  exerciseId: a.exerciseId, side: a.side, plan: planOf(a), clientId: randomUUID(), source: 'camera', outcome: 'completed', performedAt: at,
  reps: peaks.map((peakAngle, i) => ({ peakAngle, reachedTarget: Math.abs(peakAngle - a.startAngle) >= 0.8 * Math.abs(a.targetAngle - a.startAngle), t: new Date(at).getTime() + i * 4000 })), ...over,
})

before(async () => {
  if (!ready) return
  Object.assign(process.env, { VERCEL: '1', JWT_SECRET: randomBytes(32).toString('hex'), RATE_LIMIT_MAX: '100000', SMTP_PASS: '', VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '' })
  await mongoose.connect(MONGO_URI, { dbName: MONGO_DB_NAME })
  await mongoose.connection.db.dropDatabase()
  await seed(mongoose.connection.db, { patients: 28 })
  await mongoose.disconnect()
  const { app } = await import('../src/server.js')
  reminders = await import('../src/data/reminders.js')
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r) })
  base = `http://127.0.0.1:${server.address().port}`
  for (const [who, email] of Object.entries({ physio: 'physio', other: 'other', maya: 'maya', nour: 'nour', stranger: 'stranger' })) {
    tokens[who] = (await ok(null, 'POST', '/auth/login', { email: `${email}@rv2.test`, password: SEED_PASSWORD })).token
  }
  models = Object.fromEntries(await Promise.all(['Session', 'User', 'ProgramVersion', 'PrivateNote', 'PushSubscription', 'ReminderLog', 'Invite', 'Message', 'Preference'].map(async (n) => [n, (await import(`../src/models/${n}.js`)).default])))
  await Promise.all(Object.values(models).map((m) => m.init()))
})
after(async () => { server?.close(); await mongoose.disconnect() })

run('1. invitations connect one person once; other accounts see nothing', async () => {
  const { invite } = await ok('physio', 'POST', '/physio/invites', { label: 'Fictional' })
  assert.equal((await call('nour', 'PUT', '/patient/physio', { code: 'AAAA-AAAA' })).status, 404)
  const expired = await models.Invite.create({ code: 'ZZZZ-2222', physio: IDS.physio, expiresAt: new Date(Date.now() - 1000) })
  assert.equal((await call('nour', 'PUT', '/patient/physio', { code: expired.code })).status, 404)
  assert.equal((await ok('nour', 'GET', `/patient/invite/${invite.code}`)).physio.name, 'Rana Test')
  await ok('nour', 'PUT', '/patient/physio', { code: invite.code })
  assert.equal((await call('stranger', 'PUT', '/patient/physio', { code: invite.code })).status, 404) // reused
  for (const path of ['', '/sessions', '/messages', '/notes']) assert.equal((await call('other', 'GET', `/physio/patients/${IDS.nour}${path}`)).status, 404, path)
  assert.equal((await call('nour', 'GET', `/physio/patients/${IDS.nour}`)).status, 403)
  const { items } = await ok('other', 'GET', '/physio/review?status=all')
  assert.equal(items.length, 0)
  const s = await models.Session.findOne({ patient: IDS.maya })
  assert.equal((await call('stranger', 'PATCH', `/sessions/${s._id}/report`, { painScore: 1 })).status, 404)
  assert.equal((await call('other', 'POST', '/physio/review', { ref: `session:${s._id}`, status: 'handled', eventAt: new Date().toISOString() })).status, 404)
})

run('2. a three-day plan reads the same on both sides; an older plan stays unscheduled', async () => {
  const legacy = await ok('maya', 'GET', '/patient/care')
  assert.equal(legacy.today.state, 'unscheduled')
  assert.deepEqual([legacy.week.planned, legacy.week.percent, legacy.week.unlogged], [null, null, 0])

  const draft = { exercises: [{ ...heel, sets: 2, restSeconds: 30, note: 'Slowly, please.' }], schedule: { mode: 'days', days: [1, 3, 5] }, timeZone: 'Asia/Beirut', baseVersion: null }
  assert.equal((await call('physio', 'PUT', `/physio/patients/${IDS.nour}/exercises`, { ...draft, exercises: [{ ...heel, clinicalClearance: false }] })).status, 400)
  await ok('physio', 'PUT', `/physio/patients/${IDS.nour}/exercises`, draft)
  const mine = await ok('nour', 'GET', '/patient/care')
  const theirs = await ok('physio', 'GET', `/physio/patients/${IDS.nour}`)
  const pick = (e) => [e.name, e.side, e.startAngle, e.targetAngle, e.reps, e.sets, e.restSeconds, e.stopCriteria, e.note]
  assert.deepEqual(pick(mine.exercises[0]), pick(theirs.patient.exercises[0]))
  assert.deepEqual(mine.exercises[0].stopCriteria, 'Stop if you feel pain') // the author's words, untouched
  assert.deepEqual(mine.program.schedule, theirs.patient.program.schedule)
  assert.deepEqual(mine.week, theirs.week)
  assert.equal(theirs.versions[0].exercises[0].direction, 'increasing')
})

run('3. a re-sent result counts once, also when two copies arrive together', async () => {
  const r = result({ ...heel, sets: 2 }, Array(12).fill(88), new Date().toISOString())
  const [a, b] = await Promise.all([ok('nour', 'POST', '/sessions', r), ok('nour', 'POST', '/sessions', r)])
  assert.equal(a.session._id, b.session._id)
  assert.equal((await ok('nour', 'POST', '/sessions', r)).duplicate, true)
  assert.equal(await models.Session.countDocuments({ patient: IDS.nour }), 1)
  const { today } = await ok('nour', 'GET', '/patient/care')
  assert.equal(today.items[0].status, 'completed')
  // "completed" is decided from what was recorded, not from what the phone claims
  const short = await ok('nour', 'POST', '/sessions', result({ ...heel, sets: 2 }, [80], new Date().toISOString()))
  assert.equal(short.session.outcome, 'partial')
})

run('4. stop, report, answer: the first report survives a later 0/10 and the note stays private', async () => {
  const now = Date.now()
  const stop = await ok('nour', 'POST', '/sessions', result({ ...heel, sets: 2 }, [60, 55], new Date(now - 60000).toISOString(), { outcome: 'stopped', stopReason: 'pain', painScore: 8, incident: 'Sharp pain' }))
  const other = { ...heel, exerciseId: 'seated_knee_extension', startAngle: 90, targetAngle: 15 }
  await ok('nour', 'POST', '/sessions', result(other, [20, 18, 17, 16, 15, 15], new Date(now).toISOString(), { painScore: 0 }))
  const find = async (status = 'open') => (await ok('physio', 'GET', `/physio/review?status=${status}&patient=${IDS.nour}`)).items.find((i) => i.ref === `session:${stop.session._id}`)
  const item = await find()
  assert.deepEqual([item.painScore, item.side, item.exerciseName, item.reasons], [8, 'right', 'Supine heel slide', ['pain', 'incident', 'stopped']])
  assert.equal((await ok('nour', 'GET', '/patient/care')).today.state, 'stopped')

  await ok('physio', 'GET', `/physio/patients/${IDS.nour}`) // opening it settles nothing
  assert.equal((await find()).status, 'open')
  await ok('physio', 'POST', '/physio/review', { ref: item.ref, status: 'acknowledged', eventAt: item.at })
  assert.equal((await find()).status, 'acknowledged')
  const msg = { text: 'Rest today. Fictional reply.', session: stop.session._id, clientId: randomUUID() }
  await ok('physio', 'POST', `/physio/patients/${IDS.nour}/messages`, msg)
  await ok('physio', 'POST', `/physio/patients/${IDS.nour}/messages`, msg) // retry
  assert.equal((await find()).status, 'replied')
  await ok('physio', 'POST', '/physio/review', { ref: item.ref, status: 'reviewed', eventAt: item.at })
  assert.equal(await find(), undefined)
  const settled = await find('all')
  assert.deepEqual(settled.history.map((h) => [h.status, h.byName]), [['acknowledged', 'Rana Test'], ['replied', 'Rana Test'], ['reviewed', 'Rana Test']])

  await ok('physio', 'POST', `/physio/patients/${IDS.nour}/notes`, { text: 'PRIVATE-MARKER consider imaging' })
  const care = await ok('nour', 'GET', '/patient/care')
  assert.equal(care.messages.filter((m) => m.from === 'physio').length, 1)
  assert.equal(care.unread, 1)
  const history = await ok('nour', 'GET', '/sessions/mine')
  const seen = history.sessions.find((s) => s._id === stop.session._id)
  assert.equal(seen.replies[0].text, msg.text)
  assert.equal(seen.reviewed.by, 'Rana Test')
  for (const body of [care, history, await ok('nour', 'GET', '/auth/me'), await ok('nour', 'GET', '/me/preferences'), await ok('physio', 'GET', `/physio/patients/${IDS.nour}`), await ok('physio', 'GET', '/physio/patients')]) {
    assert.ok(!JSON.stringify(body).includes('PRIVATE-MARKER'))
  }
  assert.equal((await call('nour', 'GET', `/physio/patients/${IDS.nour}/notes`)).status, 403)

  // a new report on the same session opens it again; repeating the same one does not
  await ok('nour', 'PATCH', `/sessions/${stop.session._id}/report`, { painScore: 8 })
  assert.equal(await find(), undefined)
  await ok('nour', 'PATCH', `/sessions/${stop.session._id}/report`, { incident: 'It is swelling now' })
  assert.equal((await find()).reopened, true)

  // a question from the patient waits until it is answered
  await ok('nour', 'POST', '/patient/messages', { text: 'Can I walk?', clientId: randomUUID() })
  const q = async () => (await ok('physio', 'GET', `/physio/review?patient=${IDS.nour}&kind=question`)).items.length
  assert.equal(await q(), 1)
  await ok('physio', 'POST', `/physio/patients/${IDS.nour}/messages`, { text: 'Yes. Fictional.', clientId: randomUUID() })
  assert.equal(await q(), 0)
})

run('5. changing the plan never rewrites the past; a stale editor is told', async () => {
  const live = (await ok('physio', 'GET', `/physio/patients/${IDS.nour}`)).patient.program.version
  const put = (over) => call('physio', 'PUT', `/physio/patients/${IDS.nour}/exercises`, { exercises: [{ ...heel, targetAngle: 85 }], schedule: { mode: 'days', days: [1, 3, 5] }, ...over })
  assert.equal((await put({ baseVersion: live })).status, 200)
  const stale = await put({ baseVersion: live })
  assert.equal(stale.status, 409)
  assert.equal(stale.body.current.program.version, live + 1)
  const both = await Promise.all([put({ baseVersion: live + 1 }), put({ baseVersion: live + 1 })])
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409])

  const view = await ok('physio', 'GET', `/physio/patients/${IDS.nour}`)
  assert.ok(view.sessions.filter((s) => s.exerciseId === heel.exerciseId).every((s) => s.plan.targetAngle === 90))
  assert.equal(view.patient.exercises[0].targetAngle, 85)
  assert.equal(view.versions.at(-1).exercises[0].targetAngle, 90)

  // a result measured under the old plan keeps it, and the phone hears about the new one
  const late = await ok('nour', 'POST', '/sessions', result(heel, Array(6).fill(88), new Date().toISOString(), { programVersion: live }))
  assert.equal(late.planChanged, true)
  assert.equal(late.session.plan.targetAngle, 90)

  // renamed, then deleted: the patient's own history keeps the name it had
  const id = `custom:${IDS.custom}`
  const nameNow = async () => (await ok('maya', 'GET', '/sessions/mine')).sessions.find((s) => s.exerciseId === id).exerciseName
  assert.equal(await nameNow(), 'Arm and knee raises')
  const body = { name: 'New name', movement: 'elbow_flexion', source: 'mannequin', position: 'standing', side: 'right', startAngle: 10, endAngle: 90, setup: 'Stand', steps: ['Go'], lang: 'en' }
  await ok('physio', 'PUT', `/custom-exercises/${IDS.custom}`, body)
  assert.equal(await nameNow(), 'Arm and knee raises')
  await ok('physio', 'DELETE', `/custom-exercises/${IDS.custom}`)
  assert.equal(await nameNow(), 'Arm and knee raises')
  // and no one can fish for names in someone else's library
  assert.equal((await call('stranger', 'POST', '/sessions', result({ ...heel, exerciseId: id }, [80], new Date().toISOString()))).status, 400)
})

run('6. odd records: 12 of 6, 0/0, self-reports, out of order', async () => {
  const { sessions } = await ok('maya', 'GET', '/sessions/mine')
  const clinic = await ok('physio', 'GET', `/physio/patients/${IDS.maya}`)
  const curl = (list) => { const s = list.find((x) => x.exerciseId === 'standing_bicep_curl'); return [s.plan.reps, s.totalReps, s.goodReps] }
  assert.deepEqual(curl(sessions), [6, 12, 7])
  assert.deepEqual(curl(clinic.sessions), [6, 12, 7])
  const empty = sessions.find((s) => s.totalReps === 0)
  assert.equal(empty.painScore, 2) // feedback kept
  const now = new Date().toISOString()
  assert.equal((await call('maya', 'POST', '/sessions', result(heel, [], now))).status, 400) // nothing measured is not "completed"
  assert.equal((await call('maya', 'POST', '/sessions', result(heel, [], now, { source: 'self_report' }))).status, 400) // not allowed by this plan
  assert.equal((await call('nour', 'POST', '/sessions', result(heel, [80], now, { source: 'self_report' }))).status, 400) // no camera numbers in a self-report
  await ok('maya', 'POST', '/sessions', result(heel, [], now, { outcome: 'stopped', stopReason: 'camera' })) // a report without reps is kept
  const early = new Date(Date.now() - 20 * 86400000).toISOString()
  await ok('maya', 'POST', '/sessions', result(heel, Array(6).fill(88), early))
  const again = await ok('maya', 'GET', '/sessions/mine')
  assert.equal(again.sessions.at(-1).performedAt, early)
  const filtered = await ok('maya', 'GET', `/sessions/mine?exerciseId=${heel.exerciseId}&side=right&to=${early.slice(0, 10)}`)
  assert.equal(filtered.sessions.length, 1)
})

run('7. pause and leaving: nothing is due, access ends at once', async () => {
  await ok('physio', 'PUT', `/physio/patients/${IDS.nour}/pause`, { until: null })
  assert.equal((await ok('nour', 'GET', '/patient/care')).today.state, 'paused')
  await ok('physio', 'DELETE', `/physio/patients/${IDS.nour}/pause`)
  assert.notEqual((await ok('nour', 'GET', '/patient/care')).today.state, 'paused')
  await ok('nour', 'DELETE', '/patient/physio')
  assert.equal((await call('physio', 'GET', `/physio/patients/${IDS.nour}`)).status, 404)
  assert.equal((await call('physio', 'POST', `/physio/patients/${IDS.nour}/messages`, { text: 'x' })).status, 404)
  assert.equal((await call('nour', 'POST', '/patient/messages', { text: 'x' })).status, 403)
  const care = await ok('nour', 'GET', '/patient/care')
  assert.equal(care.today.state, 'noPlan')
  assert.ok(care.versions.every((v) => v.endedOn))
  assert.ok((await ok('nour', 'GET', '/sessions/mine')).sessions.length > 0) // their own records stay theirs
})

run('8. notifications: pretend transport, one device, one time, never after the plan is done', async () => {
  assert.equal((await call('maya', 'POST', '/me/push', { endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) } })).status, 503)
  const sent = []
  let answer = null
  reminders.setTransport(async (sub, payload) => { if (answer) throw Object.assign(new Error('x'), { statusCode: answer(sub) }); sent.push([sub.endpoint, payload]) })
  assert.equal((await call('maya', 'POST', '/me/push', { endpoint: 'https://127.0.0.1/x', keys: { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) } })).status, 400)
  const add = (who, n) => ok(who, 'POST', '/me/push', { endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) }, label: `Phone ${n}` })
  await add('maya', 'old'); const view = await add('maya', 'new')
  assert.ok(!JSON.stringify(view).includes('fcm.googleapis.com'))

  await ok('physio', 'PUT', `/physio/patients/${IDS.maya}/exercises`, { exercises: [heel], schedule: { mode: 'days', days: [0, 1, 2, 3, 4, 5, 6] }, timeZone: 'UTC' })
  await models.Session.deleteMany({ patient: IDS.maya, performedAt: { $gte: new Date(Date.now() - 86400000) } })
  await ok('maya', 'PUT', '/me/preferences', { reminders: { time: '12:00', timeZone: 'UTC', quietFrom: '22:00', quietTo: '07:00' } })
  const noon = new Date(`${new Date().toISOString().slice(0, 10)}T12:05:00Z`)
  const go = (now = noon) => reminders.dispatchFor(IDS.maya, { now })
  await Promise.all([go(), go(), go()]) // three workers at once
  assert.equal(sent.length, 1)
  assert.match(sent[0][0], /new$/)
  assert.equal(JSON.parse(sent[0][1]).body, 'You have an update in RehabVision.')

  // a failed send is retried with a wait; a browser that is gone is forgotten
  await models.ReminderLog.deleteMany({}); sent.length = 0
  answer = () => 500
  await go(); await go()
  assert.equal((await models.ReminderLog.findOne({ user: IDS.maya })).attempts, 1)
  answer = (s) => (s.endpoint.endsWith('new') ? 410 : null)
  reminders.setTransport(async (sub, payload) => { if (sub.endpoint.endsWith('new')) throw Object.assign(new Error('gone'), { statusCode: 410 }); sent.push([sub.endpoint, payload]) })
  await go(new Date(noon.getTime() + 2 * 60000))
  assert.match(sent[0][0], /old$/)
  assert.equal(await models.PushSubscription.countDocuments({ user: IDS.maya }), 1)

  // done, paused or disconnected: nothing goes out
  const nothing = async (label) => { await models.ReminderLog.deleteMany({}); sent.length = 0; await go(); assert.equal(sent.length, 0, label) }
  await ok('physio', 'PUT', `/physio/patients/${IDS.maya}/pause`, { until: null }); await nothing('paused')
  await ok('physio', 'DELETE', `/physio/patients/${IDS.maya}/pause`)
  await ok('maya', 'POST', '/sessions', result(heel, Array(6).fill(88), new Date().toISOString())); await nothing('completed')
  // the same browser used by someone else stops belonging to the first person
  await add('nour', 'old')
  assert.equal(await models.PushSubscription.countDocuments({ user: IDS.maya }), 0)
  reminders.setTransport(null)
})

run('9. thirty patients: the list and the review list stay small and filterable', async () => {
  const t = Date.now()
  const { patients } = await ok('physio', 'GET', '/physio/patients')
  const review = await ok('physio', 'GET', '/physio/review')
  assert.ok(Date.now() - t < 3000)
  assert.ok(patients.length >= 29)
  assert.ok(patients.every((p) => p.summary.state))
  assert.ok(review.items.length <= review.pageSize && review.total === review.counts.open)
  const p2 = await ok('physio', 'GET', '/physio/review?status=all&page=2')
  assert.ok(p2.items.every((i) => !review.items.slice(0, 1).some((x) => x.ref === i.ref)))
})

run('10. settings are private and each milestone is given once', async () => {
  assert.equal((await ok('maya', 'PUT', '/me/preferences', { goal: 'Walk to school with my friends', milestone: 'firstSetup' })).milestone, 'firstSetup')
  assert.equal((await ok('maya', 'PUT', '/me/preferences', { milestone: 'firstSetup' })).milestone, null)
  assert.equal((await call('maya', 'PUT', '/me/preferences', { reminders: { 'time.$where': '1' } })).status, 400)
  assert.ok(!JSON.stringify(await ok('physio', 'GET', `/physio/patients/${IDS.maya}`)).includes('Walk to school'))
  const { template } = await ok('physio', 'POST', '/physio/templates', { name: 'Knee basics', exercises: [{ ...heel, note: 'For Maya', _id: 'x' }], schedule: { mode: 'days', days: [1], start: '2026-01-01' } })
  assert.deepEqual([template.exercises[0].clinicalClearance, template.exercises[0].note, template.schedule.start], [undefined, undefined, undefined])
  assert.equal((await ok('other', 'GET', '/physio/templates')).templates.length, 0)
})
