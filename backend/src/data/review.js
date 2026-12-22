// =============================================================================
// review.js — the physio's review list. An item is something a patient reported,
// asked, or stopped, or a plain fact about the week. The rules are the ones the
// app already had (flags.js: pain 7/10 or more, an incident note, under half of
// the reps on target); no score, no diagnosis.
//
//   report   one session with high pain, a problem note or an early stop
//   question the patient wrote and has no answer yet
//   missing  planned days with no record. That is "no record", not "did nothing"
//   quality  under half of the measured reps reached the target (7 days)
//   tracking sessions where the camera measured nothing (7 days)
//   quiet    exercises without fixed days, and no record for 7 days
//
// Each item keeps its own trigger: a later, better result never removes it.
// What the physio did about it is a ReviewAction with the same `ref`.
// =============================================================================

import { FLAG_DAYS, HIGH_PAIN, MIN_QUALITY } from './flags.js'

// A reply answers a question; a report stays open until it is marked reviewed or handled
const isResolved = (kind, status) => ['reviewed', 'handled'].includes(status) || (kind === 'question' && status === 'replied')

// Database filter for sessions that need a look
export const reportFilter = {
  $or: [{ painScore: { $gte: HIGH_PAIN } }, { incident: { $exists: true, $nin: [null, ''] } }, { outcome: 'stopped' }],
}

export function reportReasons(s) {
  const reasons = []
  if (s.painScore >= HIGH_PAIN) reasons.push('pain')
  if (s.incident) reasons.push('incident')
  if (s.outcome === 'stopped') reasons.push('stopped')
  return reasons
}

const LEVEL = { report: 0, question: 1, quality: 2, tracking: 2, missing: 3, quiet: 3 }

// sessions: reports of these patients; threads: [{ patient, at, text, session }] unanswered;
// progress: progressFor() of the same patients; actions: this physio's ReviewActions
export function reviewItems({ patients, sessions, threads, progress, actions, now = new Date() }) {
  const byRef = new Map(actions.map((a) => [a.ref, a]))
  const names = new Map(patients.map((p) => [String(p._id), p.name]))
  const items = []
  const add = (item) => {
    const a = byRef.get(item.ref)
    // a report newer than the decision opens the item again
    const current = a && new Date(a.eventAt) >= new Date(item.at) ? a : null
    const status = current?.status ?? 'open'
    items.push({ ...item, patientName: names.get(String(item.patient)), status, reopened: Boolean(a && !current), resolved: isResolved(item.kind, status), history: a?.history ?? [] })
  }
  for (const s of sessions) {
    if (!names.has(String(s.patient))) continue
    add({
      ref: `session:${s._id}`, kind: 'report', patient: s.patient, session: s._id, at: s.reportedAt ?? s.performedAt, performedAt: s.performedAt,
      exerciseId: s.exerciseId, exerciseName: s.exerciseName, side: s.side, reasons: reportReasons(s),
      painScore: s.painScore, incident: s.incident, stopReason: s.stopReason,
    })
  }
  for (const m of threads) {
    if (names.has(String(m.patient))) add({ ref: `thread:${m.patient}`, kind: 'question', patient: m.patient, session: m.session, at: m.at, text: m.text })
  }
  const since = new Date(now).getTime() - FLAG_DAYS * 86400000
  for (const p of patients) {
    const pr = progress.get(String(p._id))
    if (!pr) continue
    const recent = pr.sessions.filter((s) => new Date(s.performedAt).getTime() >= since && s.outcome !== 'skipped')
    const measured = recent.filter((s) => s.source !== 'self_report')
    const total = measured.reduce((n, s) => n + (s.totalReps ?? 0), 0)
    const good = measured.reduce((n, s) => n + (s.goodReps ?? 0), 0)
    const last = recent.at(-1)?.performedAt
    const signal = (kind, at, extra) => add({ ref: `signal:${kind}:${p._id}:${pr.week.from}`, kind, patient: p._id, at, ...extra })
    if (pr.week.unlogged > 0) signal('missing', `${pr.week.days.filter((d) => d.status === 'unlogged').at(-1).date}T12:00:00.000Z`, { unlogged: pr.week.unlogged, due: pr.week.due })
    if (total > 0 && good / total < MIN_QUALITY) signal('quality', last, { good, total })
    if (measured.length && total === 0) signal('tracking', last, { sessions: measured.length })
    if (p.exercises?.length && pr.week.mode === 'none' && !recent.length && pr.today.state === 'unscheduled') signal('quiet', `${pr.week.from}T00:00:00.000Z`)
  }
  return items.sort((a, b) => LEVEL[a.kind] - LEVEL[b.kind] || new Date(b.at) - new Date(a.at))
}
