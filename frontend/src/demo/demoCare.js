// =============================================================================
// demoCare.js — the demo's pretend server for programs, reviews, messages, notes,
// templates and the sample patient's own pages. The checks and rules are the ones
// the real server uses (shared/); only the storage is a plain object.
// Returns undefined for a route it doesn't know (demoBackend.js then refuses it).
// =============================================================================

import { affectedDates, checkAssignments, checkSchedule, programChanges } from '../shared/program.js'
import { ACTIONS, BARRIERS, periodSignals, ROLLING_DAYS, sessionReasons } from '../shared/review.js'
import { addDays, DEFAULT_TIME_ZONE, isDate, isPausedOn, isTimeZone, localDate, nextPlanned, versionOn, weekStart } from '../shared/schedule.js'

const DAY = 24 * 3600 * 1000
const MAX_EXERCISES = 50
const iso = (d = new Date()) => d.toISOString()
const newest = (field) => (a, b) => new Date(b[field]) - new Date(a[field])
const text = (v, max) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null)
const zoneOf = (p) => p.programs.at(-1)?.timeZone ?? DEFAULT_TIME_ZONE
const todayOf = (p) => localDate(new Date(), zoneOf(p))

// ---- The review list, made from the sample data the way the server does it ----
export function syncDemoReviews(state, newId, now = new Date()) {
  const put = (patient, item) => {
    const old = state.reviews.find((r) => r.patient === patient && r.key === item.key)
    if (!old) return state.reviews.push({ _id: newId(), patient, status: 'new', history: [], session: null, ...item })
    const added = item.reasons.some((r) => !old.reasons.includes(r))
    old.reasons = [...new Set([...old.reasons, ...item.reasons])]
    old.data = item.data
    if (added && old.status !== 'new') { old.status = 'new'; old.history.push({ action: 'new_report', at: iso(now) }) }
  }
  const from = new Date(now - ROLLING_DAYS * DAY)
  for (const p of state.patients) {
    const mine = state.sessions.filter((s) => s.patient === p._id)
    for (const s of mine) {
      const reasons = new Date(s.performedAt) >= from ? sessionReasons(s) : []
      if (reasons.length) put(p._id, { key: `session:${s._id}`, kind: 'session', reasons, session: s._id, eventAt: s.performedAt, data: {} })
    }
    for (const m of state.messages) {
      if (m.patient === p._id && m.from === 'patient' && !state.reviews.some((r) => r.key === `message:${m._id}`)) put(p._id, { key: `message:${m._id}`, kind: 'message', reasons: ['question'], session: m.session, eventAt: m.sentAt, data: { text: m.text.slice(0, 160) } })
    }
    for (const k of state.skips) {
      if (k.patient === p._id && ['discomfort', 'unclear', 'camera', 'equipment'].includes(k.barrier)) put(p._id, { key: `skip:${k.date}`, kind: 'skip', reasons: [k.barrier], eventAt: k.at, data: { date: k.date } })
    }
    const tz = zoneOf(p)
    const today = localDate(now, tz)
    const signals = periodSignals({
      programs: p.programs, pauses: p.pauses, skips: state.skips.filter((k) => k.patient === p._id), sessions: mine, recentFrom: from, today, tz, week: weekStart(today),
      assignedSince: localDate(new Date(p.programs.at(-1)?.publishedAt ?? p.linkedAt), tz),
    })
    for (const { reason, key, ...data } of signals) put(p._id, { key, kind: 'period', reasons: [reason], eventAt: iso(now), data })
  }
}

function draft(state, ctx, p, body, clearance) {
  const known = new Set([...ctx.catalogIds, ...state.custom.map((c) => c.id)])
  const a = checkAssignments(body?.exercises, { limit: MAX_EXERCISES, isKnown: (id) => known.has(id), movementOf: (id) => state.custom.find((c) => c.id === id)?.movement, clearance })
  if (a.error) return a
  const timeZone = isTimeZone(body.timeZone) ? body.timeZone : zoneOf(p)
  const today = localDate(new Date(), timeZone)
  const effectiveFrom = body.effectiveFrom ?? today
  if (!isDate(effectiveFrom) || effectiveFrom < today || effectiveFrom > addDays(today, 366)) return { error: 'The start date must be today or later' }
  const s = checkSchedule(body.schedule, effectiveFrom)
  if (s.error) return s
  const entries = [...(ctx.catalog?.exercises ?? []), ...state.custom]
  const exercises = a.exercises.map((x) => {
    const e = entries.find((y) => y.id === x.exerciseId)
    return { ...x, name: e?.name, lang: e?.lang ?? 'en', movement: e?.movement, setup: e?.setup, steps: e?.ideal_form, camera: e?.measurement?.preferred_camera_view ?? null, equipment: e?.custom ? e.equipment : null, holdSeconds: e?.custom ? e.hold_seconds : 0, media: [], ...(e?.motion ? { motion: e.motion, madeSide: e.side } : {}) }
  })
  const next = { effectiveFrom, timeZone, schedule: s.schedule, exercises }
  return { next, changes: programChanges(versionOn(p.programs, effectiveFrom) ?? p.programs.at(-1), next) }
}

const endPauses = (pauses, today) => pauses.filter((x) => x.from < today).map((x) => ({ ...x, until: x.until && x.until < today ? x.until : addDays(today, -1) }))

export function handleCare(route, query, method, body, { ctx, fail, done, newId }) {
  const { state } = ctx
  const is = (m, path) => m === method && path === route
  const sessionsOf = (id) => state.sessions.filter((s) => s.patient === id).sort(newest('performedAt'))
  const itemOut = (r) => ({ ...r, patient: { _id: r.patient, name: state.patients.find((p) => p._id === r.patient)?.name }, session: state.sessions.find((s) => s._id === r.session) ?? null })
  const send = (p, from) => {
    const words = text(body?.text, 2000)
    if (!words) fail(400, 'Write a message (max 2000 characters)')
    const again = state.messages.find((m) => m.clientId === body.clientId && m.patient === p._id && m.from === from)
    if (again) return done({ message: again })
    const message = { _id: newId(), patient: p._id, from, authorName: from === 'patient' ? p.name : ctx.physio?.name ?? '', text: words, session: body.session ?? null, clientId: body.clientId, sentAt: iso(), seenAt: null }
    state.messages.push(message)
    return done({ message })
  }
  const seen = (p, from) => { for (const m of state.messages) if (m.patient === p._id && m.from === from) m.seenAt ??= iso(); return done({ ok: true }) }

  // ---- The physio's pages ----
  if (is('GET', '/physio/overview')) {
    syncDemoReviews(state, newId)
    const since = Date.now() - ROLLING_DAYS * DAY
    const patients = state.patients.map((p) => {
      const today = todayOf(p)
      const current = versionOn(p.programs, today)
      const open = state.reviews.filter((r) => r.patient === p._id && r.status !== 'handled')
      return {
        _id: p._id, name: p.name, email: p.email, createdAt: p.createdAt, linkedAt: p.linkedAt, lastActivity: sessionsOf(p._id)[0]?.performedAt ?? null,
        exercises: current?.exercises.length ?? 0, schedule: current?.schedule ?? { type: 'none' }, version: p.programs.at(-1)?.version ?? 0,
        paused: isPausedOn(p.pauses, today), next: nextPlanned(p.programs, p.pauses, addDays(today, -1)),
        open: open.length, reasons: [...new Set(open.flatMap((r) => r.reasons))], unread: state.messages.filter((m) => m.patient === p._id && m.from === 'patient' && !m.seenAt).length,
      }
    })
    return done({ patients, maxExercises: null, at: iso(), counts: { patients: patients.length, reviews: patients.reduce((n, p) => n + p.open, 0), recentSessions: state.sessions.filter((s) => new Date(s.performedAt) >= since).length, days: ROLLING_DAYS } })
  }
  if (is('GET', '/physio/review')) {
    syncDemoReviews(state, newId)
    const handled = query.get('status') === 'handled'
    return done({ items: state.reviews.filter((r) => (r.status === 'handled') === handled).sort(newest('eventAt')).map(itemOut) })
  }
  let m = route.match(/^\/physio\/review\/([0-9a-f]{24})$/)
  if (m && method === 'POST') {
    const item = state.reviews.find((r) => r._id === m[1])
    if (!item) fail(404, 'Not found')
    if (!ACTIONS.includes(body?.action)) fail(400, 'Unknown action')
    const status = { acknowledge: 'acknowledged', handle: 'handled', reopen: 'new' }[body.action]
    if (item.status !== status) {
      item.status = status
      item.history.push({ action: body.action, byName: ctx.physio?.name ?? '', at: iso() })
      const s = state.sessions.find((x) => x._id === item.session)
      if (s && body.action !== 'reopen') s.review ??= { at: iso(), byName: ctx.physio?.name ?? '' }
    }
    return done({ item: itemOut(item) })
  }
  m = route.match(/^\/physio\/patients\/([0-9a-f]{24})(\/.+)?$/)
  if (m) {
    const p = state.patients.find((x) => x._id === m[1])
    if (!p) fail(404, 'Patient not found')
    const what = `${method} ${m[2] ?? ''}`
    if (what === 'GET /workspace') {
      syncDemoReviews(state, newId)
      return done({
        patient: { _id: p._id, name: p.name, email: p.email, linkedAt: p.linkedAt }, programs: p.programs, pauses: p.pauses, planSeen: p.planSeen, timeZone: zoneOf(p), today: todayOf(p),
        sessions: sessionsOf(p._id), more: false, skips: state.skips.filter((k) => k.patient === p._id), messages: state.messages.filter((x) => x.patient === p._id),
        notes: state.notes.filter((x) => x.patient === p._id).sort(newest('createdAt')), review: state.reviews.filter((r) => r.patient === p._id).sort(newest('eventAt')).map(itemOut), maxExercises: null,
      })
    }
    if (what === 'GET /results') return done({ sessions: [], more: false })
    if (what === 'POST /program/preview' || what === 'POST /program') {
      const publish = what === 'POST /program'
      const base = p.programs.at(-1)?.version ?? 0
      const d = draft(state, ctx, p, body, publish)
      if (d.error) fail(400, d.error)
      if (!publish) return done({ changes: d.changes, next: d.next, base, affected: affectedDates(p.programs, { ...d.next, version: Infinity }, p.pauses) })
      if (body.baseVersion !== base) fail(409, 'This program was changed somewhere else since you opened it')
      const program = { ...d.next, version: base + 1, changes: d.changes, publishedAt: iso(), physioName: ctx.physio?.name ?? '' }
      p.programs.push(program)
      return done({ program })
    }
    if (m[2] === '/pause' && ['POST', 'DELETE'].includes(method)) {
      const today = todayOf(p)
      const { from = today, until = null } = body ?? {}
      if (method === 'POST' && (!isDate(from) || from < today || (until !== null && (!isDate(until) || until < from)))) fail(400, 'Choose valid dates for the break')
      p.pauses = [...endPauses(p.pauses, today), ...(method === 'POST' ? [{ from, until, at: iso() }] : [])]
      return done({ pauses: p.pauses })
    }
    if (what === 'POST /messages') return send(p, 'physio')
    if (what === 'PUT /messages/seen') return seen(p, 'patient')
    if (what === 'POST /notes') {
      const words = text(body?.text, 2000)
      if (!words) fail(400, 'Write a note (max 2000 characters)')
      const note = { _id: newId(), patient: p._id, text: words, createdAt: iso(), updatedAt: iso() }
      state.notes.push(note)
      return done({ note })
    }
    if (what === 'DELETE ') {
      state.patients = state.patients.filter((x) => x !== p)
      for (const k of ['sessions', 'messages', 'notes', 'reviews', 'skips']) state[k] = state[k].filter((x) => x.patient !== p._id)
      return done({ ok: true })
    }
  }
  m = route.match(/^\/physio\/(notes|templates)(?:\/([0-9a-f]{24}))?$/)
  if (m) {
    const list = state[m[1]]
    const i = m[2] ? list.findIndex((x) => x._id === m[2]) : -1
    if (m[2] && i < 0) fail(404, 'Not found')
    if (method === 'DELETE' && m[2]) { list.splice(i, 1); return done({ ok: true }) }
    if (m[1] === 'notes' && method === 'PUT' && m[2]) {
      const words = text(body?.text, 2000)
      if (!words) fail(400, 'Write a note (max 2000 characters)')
      Object.assign(list[i], { text: words, updatedAt: iso() })
      return done({ note: list[i] })
    }
    if (m[1] === 'templates' && method === 'GET') return done({ templates: [...list].sort((a, b) => a.name.localeCompare(b.name)) })
    if (m[1] === 'templates' && ['POST', 'PUT'].includes(method)) {
      const name = text(body?.name, 80)
      if (!name) fail(400, 'Give the template a name (max 80 characters)')
      const known = new Set([...ctx.catalogIds, ...state.custom.map((c) => c.id)])
      const a = checkAssignments(body.exercises, { limit: MAX_EXERCISES, isKnown: (id) => known.has(id), clearance: false })
      if (a.error) fail(400, a.error)
      if (!a.exercises.length) fail(400, 'Add at least one exercise')
      const s = checkSchedule(body.schedule && { ...body.schedule, endDate: undefined })
      if (s.error) fail(400, s.error)
      const template = { _id: m[2] ?? newId(), name, exercises: a.exercises, schedule: s.schedule }
      if (m[2]) list[i] = template
      else list.push(template)
      return done({ template })
    }
  }

  // ---- The sample patient's own pages (the demo's "Patient view") ----
  const me = state.patients.find((p) => p._id === ctx.patientId)
  if (!me) return undefined
  const today = todayOf(me)
  if (is('GET', '/patient/plan')) {
    const replies = state.messages.filter((x) => x.patient === me._id && x.from === 'physio')
    return done({
      programs: me.programs.map((v) => ({ ...v, physioName: v.physioName || ctx.physio?.name })), current: versionOn(me.programs, today)?.version ?? null, pauses: me.pauses, planSeen: me.planSeen, timeZone: zoneOf(me), today, at: iso(),
      sessions: sessionsOf(me._id).filter((s) => Date.now() - new Date(s.performedAt) < 15 * DAY).map(({ reps: _, ...s }) => s), skips: state.skips.filter((k) => k.patient === me._id),
      unread: replies.filter((x) => !x.seenAt).length, lastReply: replies.at(-1) ?? null, lastActivity: sessionsOf(me._id)[0]?.performedAt ?? null, care: me.care,
    })
  }
  if (is('PUT', '/patient/plan/seen')) { me.planSeen = Math.max(me.planSeen ?? 0, body.version); return done({ planSeen: me.planSeen }) }
  if (is('POST', '/patient/skip')) {
    if (body?.barrier !== undefined && !BARRIERS.includes(body.barrier)) fail(400, 'Unknown reason')
    state.skips = [...state.skips.filter((k) => k.patient !== me._id || k.date !== today), { patient: me._id, date: today, barrier: body?.barrier, at: iso() }]
    return done({ skip: { date: today, barrier: body?.barrier } })
  }
  if (is('DELETE', '/patient/skip')) { state.skips = state.skips.filter((k) => k.patient !== me._id || k.date !== today); return done({ ok: true }) }
  if (is('GET', '/patient/messages')) return done({ messages: state.messages.filter((x) => x.patient === me._id), canSend: true })
  if (is('POST', '/patient/messages')) return send(me, 'patient')
  if (is('PUT', '/patient/messages/seen')) return seen(me, 'physio')
  if (is('PUT', '/patient/care')) {
    const { milestone, ...change } = body ?? {}
    me.care = { ...me.care, ...change, ...(milestone ? { milestones: [...new Set([...(me.care.milestones ?? []), milestone])] } : {}) }
    return done({ care: me.care })
  }
  if (is('GET', '/reminders')) return done({ items: [], prefs: { push: false, asked: true, routine: true, replies: true, recap: true, followUp: false, time: '17:00', quietFrom: '21:00', quietTo: '08:00', ...me.reminders }, devices: [], pushKey: null })
  if (is('PUT', '/reminders')) { me.reminders = { ...me.reminders, ...body }; return done({ prefs: { push: false, asked: true, routine: true, replies: true, recap: true, followUp: false, time: '17:00', quietFrom: '21:00', quietTo: '08:00', ...me.reminders } }) }
  if (is('GET', '/sessions/mine')) {
    const q = (k) => query.get(k)
    const all = sessionsOf(me._id)
    const list = all.filter((s) => (!q('before') || new Date(s.performedAt) < new Date(q('before'))) && (!q('exercise') || s.exerciseId === q('exercise')) && (!q('side') || s.side === q('side'))
      && (!q('from') || localDate(new Date(s.performedAt), zoneOf(me)) >= q('from')) && (!q('to') || localDate(new Date(s.performedAt), zoneOf(me)) <= q('to')))
    const size = Number(q('limit')) || 20
    const sum = (k) => all.reduce((n, s) => n + s[k], 0)
    return done({ sessions: list.slice(0, size), more: list.length > size, totals: { sessions: all.length, goodReps: sum('goodReps'), totalReps: sum('totalReps'), thisWeek: all.filter((s) => Date.now() - new Date(s.performedAt) < 7 * DAY).length } })
  }
  if (is('POST', '/sessions')) {
    const again = state.sessions.find((s) => s.clientId === body.clientId && s.patient === me._id)
    if (again) return done({ session: again, repeated: true })
    const planned = me.programs.find((v) => v.version === body.programVersion)?.exercises.find((a) => a.exerciseId === body.exerciseId && a.side === body.side)
    const when = body.performedAt ?? iso()
    const session = {
      ...body, _id: newId(), patient: me._id, exerciseName: planned?.name, exerciseLang: planned?.lang, performedAt: when, startedAt: body.startedAt ?? when,
      occurrence: localDate(new Date(body.startedAt ?? when), zoneOf(me)), totalReps: body.reps.length, goodReps: body.reps.filter((r) => r.reachedTarget).length,
    }
    state.sessions.push(session)
    return done({ session })
  }
  m = route.match(/^\/sessions\/([0-9a-f]{24})\/report$/)
  if (m && method === 'PATCH') {
    const s = sessionsOf(me._id).find((x) => x._id === m[1])
    if (!s) fail(404, 'Not found')
    for (const k of ['painScore', 'incident', 'note', 'difficulty', 'barrier']) if (body[k] !== undefined && body[k] !== null && body[k] !== '') s[k] = body[k]
    return done({ ok: true })
  }
  return undefined
}
