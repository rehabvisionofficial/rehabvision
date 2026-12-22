// patientFilter.js — search, filters and order of the patient list (tested).
import { urgency } from '../../shared/review.js'

export const FILTERS = ['all', 'review', 'noplan', 'recent']
export const SORTS = ['review', 'name', 'activity']
const WEEK = 7 * 24 * 3600 * 1000

export function patientsShown(patients, { query = '', filter = 'all', sort = 'review' }, { now = Date.now(), locale } = {}) {
  const q = query.trim().toLowerCase()
  const byName = (a, b) => a.name.localeCompare(b.name, locale)
  const at = (p) => (p.lastActivity ? new Date(p.lastActivity).getTime() : 0)
  const todo = (p) => (p.open > 0 || p.unread > 0 ? urgency(p) : Infinity)
  return patients
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q))
    .filter((p) => (filter === 'review' ? p.open > 0 || p.unread > 0 : filter === 'noplan' ? !p.exercises : filter === 'recent' ? now - at(p) <= WEEK : true))
    .sort((a, b) => (sort === 'activity' ? at(b) - at(a) : sort === 'review' && todo(a) !== todo(b) ? (todo(a) < todo(b) ? -1 : 1) : 0) || byName(a, b))
}
