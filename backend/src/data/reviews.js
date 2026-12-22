// =============================================================================
// reviews.js — keeps the review list (models/ReviewItem.js) up to date.
// Items are made when something is reported, and checked again whenever a physio
// opens the list, so a report saved while this code wasn't running still shows.
// Rules: shared/review.js.
// =============================================================================

import ReviewItem from '../models/ReviewItem.js'
import Session from '../models/Session.js'
import Program from '../models/Program.js'
import RoutineSkip from '../models/RoutineSkip.js'
import User from '../models/User.js'
import { periodSignals, ROLLING_DAYS, sessionReasons } from '../shared/review.js'
import { DEFAULT_TIME_ZONE, localDate, weekStart } from '../shared/schedule.js'

const DAY = 24 * 3600 * 1000
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// The items one saved result calls for (none for an ordinary one)
const sessionItem = (s) => {
  const reasons = sessionReasons(s)
  return reasons.length ? { key: `session:${s._id}`, kind: 'session', reasons, session: s._id, eventAt: s.performedAt, data: {} } : null
}

// Creates the item, or adds what is new to it. Something new reopens a handled one.
async function put(physio, patient, item, existing, now) {
  if (!existing) {
    await ReviewItem.updateOne({ physio, patient, key: item.key }, { $setOnInsert: { ...item, physio, patient, status: 'new', history: [] } }, { upsert: true })
      .catch((e) => { if (e.code !== 11000) throw e }) // the same item from another request
    return
  }
  const added = item.reasons.some((r) => !existing.reasons.includes(r)) ||
    (item.data.dates ?? []).some((d) => !existing.data?.dates?.includes(d)) // another planned day without a record
  if (!added && same(existing.data, item.data)) return
  await ReviewItem.updateOne({ _id: existing._id }, {
    $set: { reasons: [...new Set([...existing.reasons, ...item.reasons])], data: item.data, ...(added && existing.status !== 'new' ? { status: 'new', eventAt: item.eventAt } : {}) },
    ...(added && existing.status !== 'new' ? { $push: { history: { action: 'new_report', at: now } } } : {}),
  })
}

export async function reviewSession(session, now = new Date()) {
  if (!session.physio) return
  const item = sessionItem(session)
  if (!item) return
  const existing = await ReviewItem.findOne({ physio: session.physio, patient: session.patient, key: item.key }).lean()
  await put(session.physio, session.patient, item, existing, now)
}

export async function reviewMessage(message) {
  await put(message.physio, message.patient, {
    key: `message:${message._id}`, kind: 'message', reasons: ['question'], session: message.session, eventAt: message.sentAt, data: { text: message.text.slice(0, 160) },
  }, null, new Date())
}

export async function reviewSkip(skip) {
  if (!['discomfort', 'unclear', 'camera', 'equipment'].includes(skip.barrier)) return
  await put(skip.physio, skip.patient, { key: `skip:${skip.date}`, kind: 'skip', reasons: [skip.barrier], session: null, eventAt: skip.at, data: { date: skip.date } }, null, new Date())
}

// Everything the last 7 days say about this physio's patients
export async function syncReviews(physio, { patientIds, now = new Date() } = {}) {
  const patients = await User.find({ role: 'patient', physio: physio._id, ...(patientIds ? { _id: { $in: patientIds } } : {}) })
    .select('exercises programPauses linkedAt createdAt').lean()
  if (!patients.length) return
  const ids = patients.map((p) => p._id)
  const since = new Date(now.getTime() - 15 * DAY) // two calendar weeks at most
  const [sessions, programs, skips, existing] = await Promise.all([
    Session.find({ patient: { $in: ids }, performedAt: { $gte: since } }).select('-reps').lean(),
    Program.find({ patient: { $in: ids }, physio: physio._id, endedOn: { $exists: false } }).select('patient version effectiveFrom timeZone exercises.exerciseId exercises.side exercises.reps exercises.sets schedule publishedAt').sort({ version: 1 }).lean(),
    RoutineSkip.find({ patient: { $in: ids }, at: { $gte: since } }).lean(),
    ReviewItem.find({ physio: physio._id, patient: { $in: ids }, eventAt: { $gte: since } }).lean(),
  ])
  const group = (list) => list.reduce((m, x) => m.set(String(x.patient), [...(m.get(String(x.patient)) ?? []), x]), new Map())
  const [bySession, byProgram, bySkip] = [sessions, programs, skips].map(group)
  const known = new Map(existing.map((i) => [`${i.patient}:${i.key}`, i]))
  const work = []
  for (const p of patients) {
    const id = String(p._id)
    const mine = bySession.get(id) ?? []
    const versions = byProgram.get(id) ?? ((p.exercises ?? []).length ? [{ version: 0, effectiveFrom: '2000-01-01', exercises: p.exercises, schedule: { type: 'none' } }] : [])
    const tz = versions.at(-1)?.timeZone ?? DEFAULT_TIME_ZONE
    const today = localDate(now, tz)
    const from = new Date(now.getTime() - ROLLING_DAYS * DAY)
    for (const s of mine) {
      // Only what happened with this physio, and only recent reports
      if (!s.physio?.equals(physio._id) || s.performedAt < from) continue
      const item = sessionItem(s)
      if (item) work.push(() => put(physio._id, p._id, item, known.get(`${id}:${item.key}`), now))
    }
    const week = weekStart(today)
    // Days that an earlier week's item already told about are not raised a second time
    const told = new Set(existing.filter((i) => String(i.patient) === id && i.reasons[0] === 'missed' && !i.key.endsWith(week)).flatMap((i) => i.data?.dates ?? []))
    const signals = periodSignals({
      programs: versions, pauses: p.programPauses ?? [], skips: bySkip.get(id) ?? [],
      sessions: mine.filter((s) => s.physio?.equals(physio._id)), recentFrom: from, today, tz, week,
      assignedSince: localDate(versions.at(-1)?.publishedAt ?? p.linkedAt ?? p.createdAt ?? now, tz),
    }).map((x) => (x.dates ? { ...x, dates: x.dates.filter((d) => !told.has(d)) } : x)).filter((x) => !x.dates || x.dates.length)
    for (const { reason, key, ...data } of signals) {
      work.push(() => put(physio._id, p._id, { key, kind: 'period', reasons: [reason], session: null, eventAt: now, data }, known.get(`${id}:${key}`), now))
    }
    // The missing records arrived later (sent when the phone was back online)
    for (const i of existing) {
      if (String(i.patient) === id && ['missed', 'quiet'].includes(i.reasons[0]) && i.key.endsWith(week) && i.status !== 'handled' && !signals.some((x) => x.key === i.key)) {
        work.push(() => ReviewItem.updateOne({ _id: i._id }, { $set: { status: 'handled' }, $push: { history: { action: 'records_arrived', at: now } } }))
      }
    }
  }
  for (let i = 0; i < work.length; i += 20) await Promise.all(work.slice(i, i + 20).map((f) => f()))
}

export async function openCounts(physioId) {
  const rows = await ReviewItem.aggregate([
    { $match: { physio: physioId, status: { $ne: 'handled' } } },
    { $group: { _id: '$patient', open: { $sum: 1 }, reasons: { $push: '$reasons' } } },
  ])
  return new Map(rows.map((r) => [String(r._id), { open: r.open, reasons: [...new Set(r.reasons.flat())] }]))
}
