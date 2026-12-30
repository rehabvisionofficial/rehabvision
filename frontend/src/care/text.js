// =============================================================================
// text.js — programs, dates and reasons in words, shared by the patient and the
// clinic pages. `ctx` = { t, lang, locale, catalog } (useLang() plus the exercise list).
// =============================================================================

import { choiceOf } from '../shared/motion.js'
import { exerciseName } from './names.js'

// Civil dates ("2026-03-09") have no time zone: format them as they are
const civil = (date, locale, options) => new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
export const dayName = (date, locale) => civil(date, locale, { weekday: 'long' })
export const longDay = (date, locale) => civil(date, locale, { weekday: 'long', day: 'numeric', month: 'long' })
export const shortDay = (date, locale) => civil(date, locale, { day: 'numeric', month: 'short' })
export const mediumDay = (date, locale) => civil(date, locale, { day: 'numeric', month: 'short', year: 'numeric' })
export const weekdayLabel = (n, locale, style = 'short') => civil(`2024-01-0${n}`, locale, { weekday: style }) // 1 January 2024 was a Monday

// Moments, in the reader's own time zone
export const when = (instant, locale) => new Date(instant).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
export const onDay = (instant, locale) => new Date(instant).toLocaleDateString(locale, { dateStyle: 'medium' })
export const atTime = (instant, locale) => new Date(instant).toLocaleTimeString(locale, { timeStyle: 'short' })

export const listOf = (items, locale) => {
  try { return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items) } catch { return items.join(', ') }
}

export function scheduleText(s, { t, locale }) {
  const c = t.care.sched
  if (!s || s.type === 'none') return c.none
  const base = s.type === 'weekly' ? c.weekly(s.perWeek) : c.days(listOf(s.days.map((d) => weekdayLabel(d, locale, s.days.length > 3 ? 'short' : 'long')), locale))
  return s.endDate ? c.until(base, mediumDay(s.endDate, locale)) : base
}

const LONG = ['howTo', 'stopCriteria', 'instructions', 'recognition']
export function changeText(change, ctx) {
  const c = ctx.t.care
  if (change.type === 'order') return c.change.order
  if (change.type === 'schedule') return c.change.schedule(scheduleText(change.from, ctx), scheduleText(change.to, ctx))
  const x = `${exerciseName(change, ctx)} (${ctx.t[choiceOf(change)]})`
  if (change.type === 'added') return c.change.added(x)
  if (change.type === 'removed') return c.change.removed(x)
  if (change.field === 'rhythm') return c.change.field(x, c.fields.rhythm, ctx.t[change.from], ctx.t[change.to])
  const unit = change.field.endsWith('Angle') || change.field.startsWith('permitted') ? '°' : ''
  return LONG.includes(change.field)
    ? c.change.text(x, c.fields[change.field])
    : c.change.field(x, c.fields[change.field], `${change.from}${unit}`, `${change.to}${unit}`)
}

export function reasonText(reason, item, { t, locale }) {
  const r = t.care.reason
  if (reason === 'pain') return r.pain(item.session?.painScore ?? t.care.noAnswer)
  if (reason === 'low_target') return r.low_target(item.data?.good ?? 0, item.data?.total ?? 0)
  if (reason === 'missed') return r.missed(item.data?.dates?.length ?? 0, listOf((item.data?.dates ?? []).map((d) => shortDay(d, locale)), locale))
  return r[reason] ?? reason
}

// Older versions of the app pre-selected 0 on the pain question, so a 0 saved
// without an id from the phone may mean "not answered"
export const painUnsure = (s) => s.painScore === 0 && !s.clientId
