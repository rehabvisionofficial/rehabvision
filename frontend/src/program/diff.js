// =============================================================================
// diff.js — what changed between two plans, item by item. The physio sees it
// before publishing, the patient sees it after. Same exercise, other side = a
// different item (removed + added), which is exactly what must stand out.
// =============================================================================

import { itemKey } from './schedule.js'

const FIELDS = ['startAngle', 'targetAngle', 'permittedMin', 'permittedMax', 'reps', 'sets', 'restSeconds', 'stopCriteria', 'note']
const plain = (a, f) => (f === 'sets' ? a.sets ?? 1 : f === 'restSeconds' ? a.restSeconds ?? 0 : a[f] ?? '')

export function diffPlans(before = [], after = []) {
  const old = new Map(before.map((a) => [itemKey(a), a]))
  const now = new Map(after.map((a) => [itemKey(a), a]))
  const out = []
  for (const a of after) {
    const b = old.get(itemKey(a))
    if (!b) {
      const other = before.find((x) => x.exerciseId === a.exerciseId && !now.has(itemKey(x)))
      out.push({ kind: 'added', item: a, otherSide: Boolean(other) })
      continue
    }
    const fields = FIELDS.filter((f) => plain(a, f) !== plain(b, f)).map((f) => [f, plain(b, f), plain(a, f)])
    // up instead of down (or the reverse) is worth a second look
    const turned = Math.sign(a.targetAngle - a.startAngle) !== Math.sign(b.targetAngle - b.startAngle)
    if (fields.length) out.push({ kind: 'changed', item: a, fields, turned })
  }
  for (const b of before) if (!now.has(itemKey(b))) out.push({ kind: 'removed', item: b })
  return out
}
