// timelineData.js — published plans, exercises, messages and the physio's own
// decisions in one list, newest first. Private notes are not part of it.
export function timelineOf({ versions, sessions, messages, review }) {
  const events = [
    ...versions.map((v) => ({ kind: 'plan', at: v.createdAt, id: `v${v._id}`, version: v })),
    ...versions.filter((v) => v.endedOn).map((v) => ({ kind: 'ended', at: `${v.endedOn}T23:59:59Z`, id: `e${v._id}`, version: v })),
    ...sessions.map((s) => ({ kind: 'session', at: s.performedAt, id: `s${s._id}`, session: s })),
    ...messages.map((m) => ({ kind: 'message', at: m.createdAt, id: `m${m._id}`, message: m })),
    ...review.flatMap((i) => i.history.map((h, n) => ({ kind: 'decision', at: h.at, id: `${i.ref}:${n}`, item: i, decision: h }))),
  ]
  return events.sort((a, b) => new Date(b.at) - new Date(a.at))
}
