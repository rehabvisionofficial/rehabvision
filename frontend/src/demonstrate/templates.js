// templates.js — approved exercises made by demonstration, in this browser only.
// A template keeps the reviewed movement and what was observed: no pictures, no body points.
// A plan is one fictional patient's own copy. Its goals start empty: the therapist sets them,
// and changing a plan never changes the template or another plan.

import { readMotion } from '../body/motion.js'

const SHELF = 'rv-demo-templates-v1', FORMAT = 'rehabvision-template'
export const PROFILES = [{ id: 'sample-a', name: 'Sample patient A (fictional)' }, { id: 'sample-b', name: 'Sample patient B (fictional)' }]
export const GOALS = { reps: [1, 100], sets: [1, 20], start: [0, 180], target: [0, 180], tolerance: [0, 45], rest: [0, 600], speed: [25, 200] }
const EMPTY = { templates: [], plans: [] }
const copy = (x) => JSON.parse(JSON.stringify(x))
const key = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

export function shelf(store = globalThis.localStorage) {
  try {
    const x = JSON.parse(store.getItem(SHELF) ?? 'null'); if (x?.version !== 1) return copy(EMPTY)
    const good = (list) => (Array.isArray(list) ? list : []).flatMap((y) => { const motion = readMotion(y?.motion); return motion && y.id ? [{ ...y, motion }] : [] })
    return { templates: good(x.templates), plans: good(x.plans) }
  } catch { return copy(EMPTY) }
}
const write = (x, store) => { store.setItem(SHELF, JSON.stringify({ version: 1, ...x })); return x }

// Only what a therapist has looked at can become a template
export function saveTemplate({ id, name, motion, observed, reviewed }, store = globalThis.localStorage) {
  if (reviewed !== true) throw new Error('Review the movement first.')
  if (!name?.trim()) throw new Error('Give the exercise a name.')
  const checked = readMotion({ ...motion, name: name.trim() }); if (!checked) throw new Error('This movement cannot be saved.')
  const all = shelf(store), old = all.templates.find((x) => x.id === id), now = new Date().toISOString()
  const { movement, side, both, start, end, reps, spread, seconds, profile, parts, choice } = observed ?? old?.observed ?? {}
  const t = { id: old?.id ?? key(), format: FORMAT, version: 1, name: name.trim().slice(0, 80), motion: checked, observed: { movement, side, both, start, end, reps, spread, seconds, ...(profile ? { profile } : {}), ...(parts ? { parts, choice } : {}) }, approvedAt: old?.approvedAt ?? now, changedAt: now }
  write({ ...all, templates: [t, ...all.templates.filter((x) => x.id !== t.id)] }, store)
  return t
}
export function usePlan(templateId, patientId, store = globalThis.localStorage) { // eslint-disable-line react-hooks/rules-of-hooks -- not a hook
  const all = shelf(store), t = all.templates.find((x) => x.id === templateId); if (!t || !PROFILES.some((p) => p.id === patientId)) return null
  const old = all.plans.find((p) => p.templateId === templateId && p.patientId === patientId); if (old) return old
  const p = { id: key(), templateId, patientId, name: t.name, motion: copy(t.motion), goals: Object.fromEntries(Object.keys(GOALS).map((k) => [k, null])) }
  write({ ...all, plans: [...all.plans, p] }, store); return p
}
export function savePlan(plan, store = globalThis.localStorage) {
  const all = shelf(store), goals = Object.fromEntries(Object.entries(GOALS).map(([k, [lo, hi]]) => { const v = plan.goals[k]; return [k, v === null || v === '' || !Number.isFinite(Number(v)) ? null : Math.min(hi, Math.max(lo, Math.round(Number(v))))] }))
  const p = { ...copy(plan), goals }; write({ ...all, plans: all.plans.map((x) => (x.id === p.id ? p : x)) }, store); return p
}
export const removeTemplate = (id, store = globalThis.localStorage) => { const all = shelf(store); write({ templates: all.templates.filter((x) => x.id !== id), plans: all.plans.filter((p) => p.templateId !== id) }, store) }
