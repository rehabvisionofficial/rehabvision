// =============================================================================
// seed.js — fictional people and sessions for local testing (nobody is real).
// Refuses to run on anything but a database on this computer whose name starts
// with "rv2-", so it can never touch real data.
//   MONGO_URI=mongodb://127.0.0.1:27117 MONGO_DB_NAME=rv2-dev node acceptance/seed.js
// Every account uses the password in SEED_PASSWORD (default below, local only).
// =============================================================================

import { pathToFileURL } from 'node:url'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

export const SEED_PASSWORD = process.env.SEED_PASSWORD || 'local-only-Password1'
const DAY = 24 * 3600 * 1000

export function assertDisposable(uri = '', name = '') {
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(uri) || !name.startsWith('rv2-')) {
    throw new Error('Refusing to run: use a local MONGO_URI and a MONGO_DB_NAME that starts with "rv2-"')
  }
}

const oid = (n) => new mongoose.Types.ObjectId(String(n).padStart(24, '0'))
export const IDS = { physio: oid(1), otherPhysio: oid(2), maya: oid(11), nour: oid(12), stranger: oid(13), custom: oid(501) }

const plan = (startAngle, targetAngle, reps) => ({ startAngle, targetAngle, permittedMin: Math.min(startAngle, targetAngle), permittedMax: Math.max(startAngle, targetAngle, 120), reps })
const assign = (exerciseId, side, start, target, reps, stopCriteria) => ({
  _id: new mongoose.Types.ObjectId(), exerciseId, side, ...plan(start, target, reps), stopCriteria, clinicalClearance: true, createdAt: new Date(), updatedAt: new Date(),
})
export function session(patient, exerciseId, side, p, peaks, at, extra = {}) {
  const reps = peaks.map((peakAngle, i) => ({
    peakAngle, reachedTarget: Math.abs(peakAngle - p.startAngle) >= 0.8 * Math.abs(p.targetAngle - p.startAngle) && (peakAngle - p.startAngle) * (p.targetAngle - p.startAngle) > 0,
    t: at.getTime() + i * 5000,
  }))
  return { _id: new mongoose.Types.ObjectId(), patient, physio: IDS.physio, exerciseId, side, plan: p, reps, totalReps: reps.length, goodReps: reps.filter((r) => r.reachedTarget).length, performedAt: at, createdAt: at, updatedAt: at, ...extra }
}

// patients: how many extra patients, for the "30 patients" and "large practice" checks
export async function seed(db, { patients = 28 } = {}) {
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10)
  const now = Date.now()
  const base = { passwordHash, emailVerified: true, lang: 'en', createdAt: new Date(now - 60 * DAY), updatedAt: new Date() }
  const physio = (id, name, email, publicId) => ({
    ...base, _id: id, name, email, role: 'physio', publicId, listed: false, region: 'beirut',
    verification: { status: 'approved', reviewedAt: new Date(), verifiedUntil: new Date(now + 300 * DAY) },
    billing: { plan: 'practice', paidUntil: new Date(now + 300 * DAY), firstPaidAt: new Date(now - 60 * DAY) },
  })
  const custom = `custom:${IDS.custom}`
  await Promise.all(['users', 'sessions', 'customexercises', 'invites'].map((c) => db.collection(c).deleteMany({})))
  await db.collection('customexercises').insertOne({
    _id: IDS.custom, owner: IDS.physio, name: 'Arm and knee raises', movement: 'elbow_flexion', source: 'mannequin', position: 'standing', side: 'right',
    startAngle: 10, endAngle: 90, setup: 'Stand tall with your feet apart.', steps: ['Raise your arm and knee together.', 'Lower slowly.'], camera: '', equipment: '', holdSeconds: 0, defaultReps: 6, lang: 'en', pose: null, createdAt: new Date(), updatedAt: new Date(),
  })
  const people = [
    physio(IDS.physio, 'Rana Test', 'physio@rv2.test', 'PT-TESTAA'),
    physio(IDS.otherPhysio, 'Omar Other', 'other@rv2.test', 'PT-TESTBB'),
    { ...base, _id: IDS.maya, name: 'Maya Example', email: 'maya@rv2.test', role: 'patient', physio: IDS.physio, exercises: [
      assign('supine_heel_slide', 'right', 15, 90, 6, 'Stop if you feel pain'),
      assign('seated_knee_extension', 'right', 90, 15, 8, 'The knee gives way'),
    ] },
    { ...base, _id: IDS.nour, name: 'Nour Example', email: 'nour@rv2.test', role: 'patient', physio: null, exercises: [] },
    { ...base, _id: IDS.stranger, name: 'Sami Stranger', email: 'stranger@rv2.test', role: 'patient', physio: IDS.otherPhysio, exercises: [] },
  ]
  for (let i = 0; i < patients; i++) {
    people.push({ ...base, _id: oid(1000 + i), name: `Patient ${String(i + 1).padStart(2, '0')} Sample`, email: `p${i + 1}@rv2.test`, role: 'patient', physio: IDS.physio,
      exercises: [assign('supine_heel_slide', i % 2 ? 'left' : 'right', 15, 90, 10, 'Sharp pain')] })
  }
  await db.collection('users').insertMany(people)

  const curl = plan(10, 90, 6)
  const ago = (d, min = 0) => new Date(now - d * DAY + min * 60000)
  const sessions = [
    // the 12/6 record: 6 planned, 12 recorded, 7 reached the target, highest 118°, average 78°
    session(IDS.maya, 'standing_bicep_curl', 'right', curl, [118, 95, 92, 88, 90, 84, 80, 72, 60, 58, 52, 47], ago(5)),
    // a legacy record with nothing measured, but with feedback
    session(IDS.maya, custom, 'right', curl, [], ago(4), { painScore: 2 }),
    session(IDS.maya, custom, 'right', curl, [70, 82, 88, 90, 91, 86], ago(3), { painScore: 8, incident: 'Sharp twinge in my elbow' }),
    session(IDS.maya, 'supine_heel_slide', 'right', plan(15, 90, 6), [80, 84, 88, 90, 91, 89], ago(3, 1), { painScore: 0 }),
    session(IDS.maya, 'seated_knee_extension', 'right', plan(90, 15, 8), [30, 26, 24, 22, 40, 20, 19, 21], ago(1), { painScore: 1 }),
  ]
  for (let i = 0; i < patients; i++) {
    for (let d = 0; d < i % 5; d++) {
      sessions.push(session(oid(1000 + i), 'supine_heel_slide', i % 2 ? 'left' : 'right', plan(15, 90, 10), [70, 75, 80, 82, 85, 84, 86, 88, 87, 90], ago(d + 0.2), i % 9 === 4 && d === 1 ? { painScore: 7 } : { painScore: i % 4 }))
    }
  }
  await db.collection('sessions').insertMany(sessions)
  return { users: people.length, sessions: sessions.length }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { MONGO_URI, MONGO_DB_NAME } = process.env
  assertDisposable(MONGO_URI, MONGO_DB_NAME)
  await mongoose.connect(MONGO_URI, { dbName: MONGO_DB_NAME })
  console.log('Seeded', await seed(mongoose.connection.db, { patients: Number(process.env.SEED_PATIENTS ?? 28) }))
  await mongoose.disconnect()
}
