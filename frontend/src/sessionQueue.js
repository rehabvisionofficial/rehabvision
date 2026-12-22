// =============================================================================
// sessionQueue.js — results that could not be sent yet, kept on this device.
// Used by api.js; storage and sending are passed in so it can be tested.
//   item = { id, userId, summary, failed? }          a result to save
//        | { id, userId, sessionId, report }         a report for a saved result
// "failed" means the server refused it for good. It stays visible until the
// patient removes it; nothing is dropped quietly.
// =============================================================================

export const newId = () => globalThis.crypto?.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

export function makeSessionQueue({ read, write, send }) {
  const all = () => {
    try { const q = JSON.parse(read() || '[]'); return Array.isArray(q) ? q : [] } catch { return [] }
  }
  // Always from storage: another tab may have changed it a moment ago
  const change = (fn) => { const q = fn(all()); write(q.length ? JSON.stringify(q) : null) }
  const update = (id, patch) => change((q) => q.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const drop = (id) => change((q) => q.filter((x) => x.id !== id))
  const refused = (e) => e.status === 400 || e.status === 404

  const post = async (summary) => (await send('/sessions', { method: 'POST', body: summary })).session

  // Sends a waiting result and takes it off the list. Answers added while it was on
  // its way (report below) are sent too.
  async function deliver(item) {
    const session = await post(item.summary)
    const now = all().find((x) => x.id === item.id)
    if (now && JSON.stringify(now.summary) !== JSON.stringify(item.summary)) {
      const { painScore, incident, note, difficulty, barrier } = now.summary
      await send(`/sessions/${session._id}/report`, { method: 'PATCH', body: { painScore, incident, note, difficulty, barrier } })
    }
    drop(item.id)
    return session
  }

  // -> { state: 'saved', session } or { state: 'pending' }. Throws if the server refuses it.
  // The result is on this device before it is sent: closing the app right now, or a
  // connection that never answers, can't lose it.
  const sending = new Map() // id -> the save() that is running
  async function save(userId, summary) {
    const id = summary.clientId ?? newId()
    change((q) => (q.some((x) => x.id === id) ? q.map((x) => (x.id === id ? { ...x, failed: undefined } : x)) : [...q, { id, userId, summary: { ...summary, clientId: id } }]))
    const item = all().find((x) => x.id === id)
    const job = deliver(item ?? { id, summary: { ...summary, clientId: id } })
    sending.set(id, job)
    try {
      return { state: 'saved', session: await job, clientId: id }
    } catch (e) {
      if (refused(e)) { update(id, { failed: e.message }); throw e }
      if (!item) throw e // this browser keeps nothing: don't say that it is waiting here
      return { state: 'pending', clientId: id }
    } finally { sending.delete(id) }
  }

  // Adds the patient's report. saved = what save() returned.
  async function report(userId, saved, summary, answers) {
    const queued = all().find((x) => x.id === saved.clientId)
    if (queued) {
      update(queued.id, { summary: { ...queued.summary, ...answers } })
      await sending.get(queued.id)?.catch(() => {})
      return all().some((x) => x.id === queued.id) ? 'pending' : 'saved'
    }
    let sessionId = saved.session?._id
    try {
      // It was sent from the queue in the meantime: the same id gives the stored record
      sessionId ??= (await post({ ...summary, clientId: saved.clientId }))._id
      await send(`/sessions/${sessionId}/report`, { method: 'PATCH', body: answers })
      return 'saved'
    } catch (e) {
      if (refused(e)) throw e
      change((q) => [...q, sessionId ? { id: newId(), userId, sessionId, report: answers } : { id: saved.clientId, userId, summary: { ...summary, clientId: saved.clientId, ...answers } }])
      return 'pending'
    }
  }

  // Sends this person's items; others' on a shared device are left alone. Returns how many results were sent.
  let running = null
  const flush = (userId) => (running ??= doFlush(userId).finally(() => { running = null }))
  async function doFlush(userId) {
    // items from before ids existed get one now, written down before the first try
    change((q) => q.map((x) => (x.id ? x : { ...x, id: newId() })).map((x) => (x.summary && !x.summary.clientId ? { ...x, summary: { ...x.summary, clientId: x.id } } : x)))
    let sent = 0
    for (const { id } of all().filter((x) => x.userId === userId && !x.failed && !sending.has(x.id))) {
      const item = all().find((x) => x.id === id) // the newest copy: a report may have been added
      if (!item) continue
      try {
        if (item.summary) { await deliver(item); sent += 1 }
        else { await send(`/sessions/${item.sessionId}/report`, { method: 'PATCH', body: item.report }); drop(id) }
      } catch (e) {
        if (e.status === 401) break // logged out: keep everything
        if (refused(e)) update(id, { failed: e.message })
      }
    }
    return sent
  }

  return { save, report, flush, forget: drop, list: (userId) => all().filter((x) => x.userId === userId) }
}
