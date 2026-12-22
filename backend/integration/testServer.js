// =============================================================================
// testServer.js — the API with made-up people, to try the website in a browser.
// Data lives in memory and is gone when it stops; nothing is sent anywhere.
//   npm run test:server   (port 5101; the website: API_PORT=5101 npm run dev -- --port 5180)
// Sign in as clinic@example.test, maya@… (days set), sami@… (no days), omar@… (one of
// two exercises done today), nour@… (not connected yet), tala@… (a break). Password: TEST_PASSWORD below.
// =============================================================================

import { useMemoryMongo } from './memoryMongo.js'

for (const k of Object.keys(process.env)) if (/^(SMTP|R2|OPENROUTER|VAPID|ADMIN|MONGO_URI|WHISH)/.test(k)) delete process.env[k]
useMemoryMongo()
const PORT = Number(process.env.TEST_PORT) || 5101
Object.assign(process.env, { MONGO_URI: 'memory', JWT_SECRET: 'integration-test-only-not-a-secret', VERCEL: '1', TRUST_PROXY: '1', CLIENT_ORIGIN: 'http://localhost:5180' })
const TEST_PASSWORD = 'example-only-1'

const { app } = await import('../src/server.js')
const { default: connectDB } = await import('../src/config/db.js')
const { hash } = await import('../src/config/passwords.js')
const { default: User } = await import('../src/models/User.js')
const { default: Program } = await import('../src/models/Program.js')
const { default: Session } = await import('../src/models/Session.js')
const { default: Message } = await import('../src/models/Message.js')
const { default: CustomExercise } = await import('../src/models/CustomExercise.js')
const { draftProgram, publishProgram } = await import('../src/data/programs.js')
const { reviewSession } = await import('../src/data/reviews.js')
const { addDays, localDate, weekday, zonedInstant } = await import('../src/shared/schedule.js')
const TZ = 'Asia/Beirut'
await connectDB()

const passwordHash = await hash(TEST_PASSWORD, 4)
const person = (role, name, extra) => User.create({ name, role, email: `${name.split(' ')[0].toLowerCase()}@example.test`, passwordHash, emailVerified: true, ...extra })
const clinic = await person('physio', 'Clinic Demo', {
  publicId: 'PT-TEST22', region: 'LB', phone: '+961 00 000 000', demo: { status: 'approved' },
  verification: { status: 'approved', verifiedUntil: new Date(Date.now() + 200 * 864e5) }, billing: { plan: 'practice', paidUntil: new Date(Date.now() + 60 * 864e5) },
})
// One physio on each step before a payment (physioStatus.js): newcomer@, late@, week@, over@
const ago = (n) => new Date(Date.now() - n * 864e5)
const okd = (n) => ({ status: 'approved', firstApprovedAt: ago(n), reviewedAt: ago(n), verifiedUntil: ago(-300) })
await Promise.all([
  person('physio', 'Newcomer Demo', { publicId: 'PT-TEST31', createdAt: ago(3) }),
  person('physio', 'Late Demo', { publicId: 'PT-TEST32', createdAt: ago(31) }),
  person('physio', 'Week Demo', { publicId: 'PT-TEST33', region: 'beirut', createdAt: ago(40), verification: okd(2) }),
  person('physio', 'Over Demo', { publicId: 'PT-TEST34', region: 'beirut', createdAt: ago(40), verification: okd(9) }),
])
const today = localDate(new Date(), TZ)
const ex = (exerciseId, side, startAngle, targetAngle, permittedMin, permittedMax, reps, o = {}) => ({ exerciseId, side, startAngle, targetAngle, permittedMin, permittedMax, reps, stopCriteria: 'Sharp pain, new swelling, or the leg gives way', clinicalClearance: true, ...o })
const slide = ex('supine_heel_slide', 'right', 15, 90, 0, 95, 6, { sets: 2, restSec: 30, instructions: 'Slowly, over about three seconds.' })
const straighten = ex('seated_knee_extension', 'right', 90, 15, 0, 100, 8, { allowSelfReport: true })
const lift = ex('standing_shoulder_forward_flexion', 'left', 10, 90, 0, 95, 10)

async function patient(name, exercises, schedule, startedDaysAgo = 15, extra = {}) {
  const p = await person('patient', name, { physio: clinic._id, linkedAt: new Date(Date.now() - 20 * 864e5), ...extra })
  if (!exercises.length) return p
  const draft = await draftProgram(clinic, p, { exercises, schedule, timeZone: TZ })
  if (draft.error) throw new Error(draft.error)
  await publishProgram(p, draft, 0)
  await Program.updateMany({ patient: p._id }, { $set: { effectiveFrom: addDays(today, -startedDaysAgo), publishedAt: new Date(Date.now() - startedDaysAgo * 864e5) } })
  await User.updateOne({ _id: p._id }, { $set: { planSeen: 1 } })
  return p
}
async function did(p, a, daysAgo, peaks, o = {}) {
  const at = daysAgo ? zonedInstant(addDays(today, -daysAgo), o.time ?? '10:00', TZ) : new Date(Date.now() - 6e5)
  const up = a.targetAngle > a.startAngle
  const need = a.startAngle + (a.targetAngle - a.startAngle) * 0.8
  const reps = peaks.map((peakAngle, i) => ({ peakAngle, reachedTarget: up ? peakAngle >= need : peakAngle <= need, t: at.getTime() + i * 5000 }))
  const { time, ...rest } = o
  const s = await Session.create({
    patient: p._id, physio: clinic._id, exerciseId: a.exerciseId, side: a.side, plan: { startAngle: a.startAngle, targetAngle: a.targetAngle, permittedMin: a.permittedMin, permittedMax: a.permittedMax, reps: a.reps, ...(a.sets ? { sets: a.sets } : {}) },
    reps, totalReps: reps.length, goodReps: reps.filter((r) => r.reachedTarget).length, performedAt: at, startedAt: at, occurrence: addDays(today, -daysAgo), programVersion: 1, source: 'camera', endReason: 'finished',
    clientId: `seed-${a.exerciseId.slice(0, 20)}-${daysAgo}`, ...rest,
  })
  await reviewSession(s)
  return s
}
const range = (n, from, to) => Array.from({ length: n }, (_, i) => Math.round(from + ((to - from) * ((i * 7) % n)) / n))

const wd = weekday(today)
const maya = await patient('Maya Test', [slide, straighten], { type: 'days', days: [...new Set([wd, ((wd + 1) % 7) + 1, ((wd + 3) % 7) + 1])].sort() })
for (const d of [14, 11, 9, 7, 5, 3]) { await did(maya, slide, d, range(12, 70 - d, 92 - d), { painScore: d > 8 ? 4 : 2, difficulty: 'right' }); await did(maya, straighten, d, range(8, 40 + d, 18 + d), { painScore: 1, time: '10:20' }) }
const sami = await patient('Sami Test', [lift], { type: 'none' })
await did(sami, lift, 2, range(12, 60, 95), { painScore: 3 })
const omar = await patient('Omar Test', [slide, straighten], { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] })
await did(omar, slide, 0, range(12, 60, 92), { painScore: 2 })
const tala = await patient('Tala Test', [lift], { type: 'weekly', perWeek: 3 }, 15, { programPauses: [{ from: addDays(today, -1), until: addDays(today, 4), at: new Date() }] })
await did(tala, lift, 4, range(10, 70, 90))
const rana = await patient('Rana Test', [lift, slide], { type: 'days', days: [1, 3, 5] })
const hurt = await did(rana, lift, 1, [52, 60, 48], { painScore: 8, endReason: 'stopped', incident: 'Sharp pain at the front of the shoulder', note: 'Should I go on tomorrow?' })
await did(rana, slide, 1, range(12, 75, 92), { painScore: 0, time: '10:30' })
await Message.create({ patient: rana._id, physio: clinic._id, from: 'patient', authorName: 'Rana Test', text: 'Should I go on tomorrow?', session: hurt._id, exerciseId: lift.exerciseId, exerciseName: 'Standing shoulder forward flexion', clientId: 'seed-message-1', sentAt: new Date(Date.now() - 36e5) })
await person('patient', 'Nour Test')
await patient('Yara Test', [], null)
for (let i = 1; i <= 24; i++) { const p = await patient(`Patient${i} Example`, i % 5 ? [i % 2 ? slide : lift] : [], { type: 'weekly', perWeek: 2 }); if (i % 3 === 0) await did(p, i % 2 ? slide : lift, i % 6, range(10, 60, 90)) }
await CustomExercise.create({ owner: clinic._id, name: 'Slow wall slide', lang: 'en', movement: 'shoulder_elevation', source: 'template', position: 'standing', side: 'left', startAngle: 20, endAngle: 90, setup: 'Stand facing the wall.', steps: ['Slide the hand up.', 'Come back slowly.'], holdSeconds: 0, defaultReps: 8 }).catch((e) => console.warn('custom:', e.message))

app.listen(PORT, '127.0.0.1', () => console.log(`Test API with made-up data on http://127.0.0.1:${PORT}`))
