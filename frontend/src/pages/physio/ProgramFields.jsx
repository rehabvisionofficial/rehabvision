// ======================================================================// ProgramFields.jsx — the editable part of a program: exercises (compact rows that
// open one at a time and can be moved by keyboard, buttons or dragging) and the
// schedule. Used for a patient's program and for templates (clearance={false}).
// Errors that need filling in are only shown after the first try (tried).
// Always on screen: what every exercise needs (side, angles, amount, safe range, when
// to stop, clearance). The rest is under "More options", which names what is in use.
// ======================================================================
import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, CircleAlert, GripVertical, Plus, Trash2 } from 'lucide-react'
import { useLang } from '../../i18n/AppLanguage'
import { ResourcePicker } from '../../components/ExerciseResources'
import ExercisePicker from '../../components/ExercisePicker'
import { Menu, More } from '../../components/More'
import ExerciseDemo from '../../show/ExerciseDemo'
import { Choices } from '../../care/FeelForm'
import { exerciseName } from '../../care/names'
import { mediumDay, weekdayLabel } from '../../care/text'
import { COMPENSATION, MAX_INSTRUCTIONS, RECOGNITION, STRICTNESS } from '../../shared/program.js'
import { choiceOf, fromChoice } from '../../shared/motion.js'
import { ANGLES, changeRow, choicesFor, defaultsFor, newRow, sidesFor, rowErrors, rowNotes, toNumber } from './programRows'

export default function ProgramFields({ rows, setRows, open, setOpen, catalog, limit, tried, clearance = true }) {
  const { t, lang } = useLang()
  const c = t.care
  const [drag, setDrag] = useState(null)
  const [said, setSaid] = useState('') // moves are announced to screen readers
  const name = (r) => exerciseName(r, { t, lang, catalog })

  const update = (key, change) => setRows(rows.map((r) => (r.key === key ? changeRow(r, change) : r)))
  const move = (from, to) => {
    if (to < 0 || to >= rows.length || from === to) return
    const next = [...rows]
    next.splice(to, 0, ...next.splice(from, 1))
    setRows(next)
    setSaid(`${name(rows[from])}: ${to + 1} / ${rows.length}`)
  }
  const add = () => {
    // the first exercise that is not in the list yet
    const ex = catalog.exercises.find((e) => !rows.some((r) => r.exerciseId === e.id)) ?? catalog.exercises[0]
    const row = newRow(catalog, ex.id)
    setRows([...rows, row])
    setOpen(row.key)
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="sr-only" role="status">{said}</p>
      <ol className="flex flex-col gap-2">
        {rows.map((r, i) => {
          const all = rowErrors(r, rows, t, { clearance })
          const err = tried ? all : Object.fromEntries(Object.entries(all).filter(([f]) => [...ANGLES, 'reps', 'sets', 'restSec', 'side', ...Object.keys(RECOGNITION)].includes(f)))
          const bad = Object.keys(err).length > 0
          const isOpen = open === r.key
          const sets = toNumber(r.sets)
          const id = (f) => `${r.key}-${f}`
          const props = (f) => ({ id: id(f), 'aria-invalid': Boolean(err[f]), 'aria-describedby': err[f] ? `${id(f)}-error` : undefined })
          const problem = (f) => err[f] && <span id={`${id(f)}-error`} className="field-error">{err[f]}</span>
          const number = (f, label, max, min = 0) => (
            <label className="field-label text-ink">{label}
              <input className="field-sm w-full" type="number" inputMode="numeric" min={min} max={max} {...props(f)} value={r[f]} onChange={(e) => update(r.key, { [f]: e.target.value })} />{problem(f)}
            </label>
          )
          const own = r.recognition ?? {}, setOwn = (f, v) => update(r.key, { recognition: { ...own, [f]: v } })
          const recognition = Object.keys(RECOGNITION).some((f) => err[f]) // something to correct there
          const inUse = [r.instructions?.trim() && c.fields.instructions, r.allowSelfReport && c.ed.selfReport, Object.values(own).some((v) => v !== '' && v != null) && c.fields.recognition].filter(Boolean).join(' · ')
          const pick = (f, label, options) => (
            <label className="field-label text-ink">{label}
              <select className="field-sm w-full" value={own[f] ?? ''} onChange={(e) => setOwn(f, e.target.value)}>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
            </label>
          )
          return (
            <li key={r.key} className={`card ${drag === i ? 'opacity-50' : ''} ${bad && tried ? 'ring-2 ring-danger' : ''}`}
              onDragOver={(e) => { if (drag !== null) e.preventDefault() }} onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null) }}>
              <div className="flex items-center gap-1 p-2 sm:gap-2">
                <span draggable onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => setDrag(null)} title={c.ed.drag} aria-hidden className="hidden cursor-grab p-2 text-muted sm:block"><GripVertical className="h-5 w-5" /></span>
                <button type="button" className="flex min-h-[2.75rem] min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-start" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.key)}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink"><bdi>{i + 1}. {name(r)}</bdi></span>
                    <span className="block text-sm text-muted"><bdi>{t[choiceOf(r)]} · {c.dose(sets || 1, toNumber(r.reps) || 0)} · {c.fromTo(r.startAngle || '–', r.targetAngle || '–')}</bdi></span>
                    {bad && <span className="flex items-center gap-1 text-sm font-medium text-danger"><CircleAlert aria-hidden className="h-4 w-4" /> {Object.values(err)[0]}</span>}
                  </span>
                  <ChevronDown aria-hidden className={`h-5 w-5 shrink-0 text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                <Menu label={`${c.actions}: ${name(r)}`} items={[
                  i > 0 && { label: c.ed.up, Icon: ArrowUp, onClick: () => move(i, i - 1) },
                  i < rows.length - 1 && { label: c.ed.down, Icon: ArrowDown, onClick: () => move(i, i + 1) },
                  { label: t.removeExercise, Icon: Trash2, danger: true, onClick: () => { setRows(rows.filter((x) => x.key !== r.key)); if (isOpen) setOpen(null) } },
                ]} />
              </div>
              {isOpen && (
                <div className="flex flex-col gap-5 border-t border-rule p-4 sm:p-5">
                  <div className="flex flex-wrap items-start gap-3">
                    <ExercisePicker catalog={catalog} label={t.exercise} value={r.exerciseId} onChange={(id2) => update(r.key, { ...defaultsFor(catalog, id2), ...(id2 === r.exerciseId ? {} : sidesFor(catalog, id2, r)) })} />
                  </div>
                  {/* all sides in view: "both sides" is one click, not a search in a list */}
                  <fieldset data-side><legend className="mb-2 font-semibold text-ink">{t.side}</legend>
                    <div className="flex flex-wrap gap-2">{choicesFor(catalog, r).map((v, n) => (
                      <label key={v} className={`choice ${choiceOf(r) === v ? 'choice-on' : ''}`}><input type="radio" className="sr-only" {...props('side')} id={n ? undefined : id('side')} name={id('side')} value={v} checked={choiceOf(r) === v} onChange={() => update(r.key, fromChoice(v))} /> {t[v]}</label>
                    ))}</div>{problem('side')}
                  </fieldset>
                  {rowNotes(r, catalog).map((n) => <p key={n} className="notice bg-amber-tint text-amber-ink"><CircleAlert aria-hidden /> {c.ed[n]}</p>)}
                  <ExerciseDemo className="max-w-md" item={r} catalog={catalog} editing />
                  <fieldset><legend className="mb-2 font-semibold text-ink">{c.ed.movement}</legend>
                    <div className="grid max-w-md grid-cols-2 gap-3">{number('startAngle', t.startDeg, 180)}{number('targetAngle', t.targetDeg, 180)}</div>
                    {Number.isFinite(toNumber(r.targetAngle) - toNumber(r.startAngle)) && toNumber(r.targetAngle) !== toNumber(r.startAngle) && <p className="mt-1 text-sm text-muted">{toNumber(r.targetAngle) > toNumber(r.startAngle) ? c.ed.upwards : c.ed.downwards}</p>}
                  </fieldset>
                  <fieldset><legend className="mb-2 font-semibold text-ink">{c.ed.dosing}</legend>
                    <div className="grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-3">{number('sets', c.ed.sets, 10, 1)}{number('reps', c.ed.repsPerSet, 100, 1)}{sets > 1 && number('restSec', c.ed.restSec, 600)}</div>
                    {sets > 1 && toNumber(r.reps) > 0 && <p className="mt-1 text-sm text-muted">{c.ed.totalReps(sets * toNumber(r.reps))}</p>}
                  </fieldset>
                  <fieldset><legend className="mb-2 font-semibold text-ink">{c.ed.safe}</legend>
                    <div className="grid max-w-md grid-cols-2 gap-3">{number('permittedMin', t.safeMinDeg, 180)}{number('permittedMax', t.safeMaxDeg, 180)}</div>
                  </fieldset>
                  <fieldset className="flex flex-col gap-3"><legend className="mb-2 font-semibold text-ink">{c.ed.safety}</legend>
                    <label className="field-label text-ink">{c.whenToStop}
                      <textarea className="field-sm min-h-[4rem]" maxLength={500} placeholder={t.stopIfPlaceholder} dir="auto" {...props('stopCriteria')} value={r.stopCriteria} onChange={(e) => update(r.key, { stopCriteria: e.target.value })} />{problem('stopCriteria')}
                    </label>
                    {clearance && (
                      <div>
                        <label className={`flex cursor-pointer items-start gap-3 rounded-xl bg-amber-tint px-4 py-3 text-sm font-medium text-amber-ink ${err.clinicalClearance ? 'outline outline-2 outline-danger' : ''}`}>
                          <input type="checkbox" {...props('clinicalClearance')} checked={r.clinicalClearance} onChange={(e) => update(r.key, { clinicalClearance: e.target.checked })} /> {t.clearance}
                        </label>{problem('clinicalClearance')}
                      </div>
                    )}
                  </fieldset>
                  <More label={c.simple.options} hint={inUse} open={recognition}>
                  <label className="field-label text-ink">{c.ed.instructions}
                    <textarea className="field-sm min-h-[4rem]" maxLength={MAX_INSTRUCTIONS} dir="auto" value={r.instructions} onChange={(e) => update(r.key, { instructions: e.target.value })} />
                  </label>
                  <label className="flex cursor-pointer items-start gap-3 text-sm font-medium text-ink"><input type="checkbox" checked={r.allowSelfReport} onChange={(e) => update(r.key, { allowSelfReport: e.target.checked })} /> {c.ed.selfReport}</label>
                  <details className="rounded-2xl bg-paper px-4 py-3 text-sm [&[open]>summary]:mb-2" open={recognition || undefined}>
                    <summary>{c.ed.rec.title}</summary>
                    <p className="mb-3 text-muted">{c.ed.rec.intro}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {pick('strictness', c.ed.rec.strictness, [['', c.ed.rec.standard], ...STRICTNESS.map((v) => [v, c.ed.rec[v]])])}
                      {pick('compensation', c.ed.rec.compensation, [['', c.ed.rec.standard], ...COMPENSATION.map((v) => [v, c.ed.rec[v]])])}
                      {Object.entries(RECOGNITION).map(([f, [lo, hi]]) => (
                        <label key={f} className="field-label text-ink">{c.ed.rec[f]}
                          <input className="field-sm w-full" type="number" inputMode="numeric" min={lo} max={hi} placeholder={c.ed.rec.standard} {...props(f)} value={own[f] ?? ''} onChange={(e) => setOwn(f, e.target.value)} />{problem(f)}
                        </label>
                      ))}
                    </div>
                  </details>
                  <ResourcePicker key={r.exerciseId} exerciseId={r.exerciseId} />
                  </More>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <button type="button" className="btn-secondary self-start" onClick={add} disabled={limit != null && rows.length >= limit}><Plus aria-hidden /> {t.addExercise}</button>
    </div>
  )
}

export function ScheduleFields({ schedule: s, setSchedule, from, setFrom, today, timeZone, errors = {}, tried, ending = true }) {
  const { t, locale } = useLang()
  const c = t.care.ed
  const set = (change) => setSchedule({ ...s, ...change })
  const problem = (f) => errors[f] && (tried || f !== 'days') && <span id={`sched-${f}`} className="field-error">{c[errors[f]]}</span>
  return (
    <section className="card flex flex-col gap-4 p-4 sm:p-5">
      <h3 className="text-lg font-semibold">{c.schedule}</h3>
      <Choices legend={c.schedule} name="schedule" options={[['none', c.schedNone], ['days', c.schedDays], ['weekly', c.schedWeekly]]} value={s.type} onChange={(type) => set({ type, ...(type === 'days' ? { days: s.days ?? [] } : {}), ...(type === 'weekly' ? { perWeek: s.perWeek ?? 3 } : {}) })} />
      {s.type === 'days' && (
        <fieldset aria-describedby={errors.days && tried ? 'sched-days' : undefined}><legend className="sr-only">{c.schedDays}</legend>
          <div className="flex flex-wrap gap-1.5">{[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <label key={d} className={`choice ${s.days.includes(d) ? 'choice-on' : ''}`}><input type="checkbox" className="sr-only" checked={s.days.includes(d)} onChange={() => set({ days: s.days.includes(d) ? s.days.filter((x) => x !== d) : [...s.days, d] })} /><span aria-hidden>{weekdayLabel(d, locale)}</span><span className="sr-only">{weekdayLabel(d, locale, 'long')}</span></label>
          ))}</div>{problem('days')}
        </fieldset>
      )}
      {s.type === 'weekly' && <label className="field-label max-w-[12rem] text-ink">{c.perWeek}<select className="field-sm" value={s.perWeek} onChange={(e) => set({ perWeek: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n}>{n}</option>)}</select></label>}
      {/* the dates in use can be read without opening them */}
      {ending && (
        <More label={c.from} hint={[from && mediumDay(from, locale), s.type !== 'none' && s.endDate && t.care.sched.until('', mediumDay(s.endDate, locale)).replace(/^[\s,،]+/, '')].filter(Boolean).join(' · ')} open={errors.from || errors.endDate}>
        <div className="flex flex-wrap gap-3">
          <label className="field-label text-ink">{c.from}<input type="date" className="field-sm" min={today} value={from} aria-invalid={Boolean(errors.from)} aria-describedby={errors.from ? 'sched-from' : undefined} onChange={(e) => setFrom(e.target.value)} />{problem('from')}</label>
          {s.type !== 'none' && <label className="field-label text-ink">{c.until}<input type="date" className="field-sm" min={from || today} value={s.endDate ?? ''} aria-invalid={Boolean(errors.endDate)} aria-describedby={errors.endDate ? 'sched-endDate' : undefined} onChange={(e) => set({ endDate: e.target.value })} />{problem('endDate')}</label>}
        </div>
        {timeZone && <p className="text-sm text-muted">{c.zone(timeZone)}</p>}
        </More>
      )}
    </section>
  )
}
