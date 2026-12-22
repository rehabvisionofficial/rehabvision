// patientList.js — search, filter and sort of the physio's patients. The tiles
// count with the same filters they open, so a number and its list always agree.
const has = {
  all: () => true,
  plan: (p) => p.exercises?.length > 0,
  noplan: (p) => !p.exercises?.length,
  paused: (p) => p.summary.state === 'paused',
  review: (p, counts) => counts[p._id] > 0,
  recent: (p) => p.summary.recent > 0,
}
const time = (p) => (p.summary.lastActivity ? new Date(p.summary.lastActivity).getTime() : 0)

export function choosePatients(patients, { search = '', filter = 'all', sort = 'name', counts = {}, locale } = {}) {
  const q = search.trim().toLocaleLowerCase(locale)
  const byName = (a, b) => a.name.localeCompare(b.name, locale)
  const order = { name: byName, activity: (a, b) => time(b) - time(a) || byName(a, b), review: (a, b) => (counts[b._id] ?? 0) - (counts[a._id] ?? 0) || byName(a, b) }[sort]
  return patients.filter((p) => has[filter](p, counts) && (!q || `${p.name}\n${p.email}`.toLocaleLowerCase(locale).includes(q))).sort(order)
}
