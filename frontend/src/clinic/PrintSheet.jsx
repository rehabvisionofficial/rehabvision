// =============================================================================
// PrintSheet.jsx — a program or a progress report on paper (or "save as PDF" in
// the browser's print window). What is on screen is what prints; the choices
// above it don't. It is built only from what the patient may read: private
// notes are not even loaded here. Nothing is sent and no public link is made.
// =============================================================================

import { useState } from 'react'
import { ArrowLeft, Printer } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import ExerciseInfo from '../patient/ExerciseInfo'
import SessionDetail from '../program/SessionDetail'
import { fmtDay, fmtWhen, scheduleText, sessionFacts } from '../program/format'
import { addDays, itemKey, localDate } from '../program/schedule'

const LONG = { day: 'numeric', month: 'long', year: 'numeric' }

export default function PrintSheet({ data, kind, catalog, nameOf, physioName, onClose }) {
  const { t, locale } = useLang()
  const c = t.clinic
  const r = c.report
  const today = data.today.date
  const [from, setFrom] = useState(addDays(today, -27))
  const [to, setTo] = useState(today)
  const [reps, setReps] = useState(false)
  const [said, setSaid] = useState(true)
  const [comment, setComment] = useState('')
  const { patient, timeZone } = data
  const sessions = data.sessions.filter((s) => { const d = localDate(s.performedAt, timeZone); return s.outcome !== 'skipped' && d >= from && d <= to }).reverse()
  const cut = data.sessions.length >= 200 && localDate(data.sessions.at(-1).performedAt, timeZone) >= from
  const schedule = patient.program?.schedule
  const progress = kind === 'progress'
  return (
    <div className="flex flex-col gap-6">
      <div className="panel flex flex-col gap-4">
        <button className="btn-ghost -ms-3 self-start" onClick={onClose}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {patient.name}</button>
        <p className="text-sm">{r.help}</p>
        {progress && (
          <div className="flex flex-wrap items-end gap-4">
            <label className="field-label text-ink">{t.care.from}<input type="date" className="field" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
            <label className="field-label text-ink">{t.care.to}<input type="date" className="field" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
            <fieldset className="flex flex-col gap-1 text-sm"><legend className="font-semibold text-ink">{r.include}</legend>
              <label className="flex items-center gap-2"><input type="checkbox" checked={reps} onChange={(e) => setReps(e.target.checked)} />{r.reps}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={said} onChange={(e) => setSaid(e.target.checked)} />{r.said}</label>
            </fieldset>
          </div>
        )}
        <label className="field-label text-ink">{r.comment}<textarea className="field" dir="auto" maxLength={1500} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
        <button className="btn-primary self-start" onClick={() => window.print()}><Printer aria-hidden /> {r.print}</button>
      </div>

      <article className="print-sheet flex flex-col gap-5 rounded-3xl bg-white p-6 ring-1 ring-rule sm:p-10">
        <header>
          <h2 className="text-2xl font-semibold">{progress ? r.progress : r.program}</h2>
          <p><b>{r.patientName}:</b> <bdi>{patient.name}</bdi></p>
          {progress ? <p>{r.period(fmtDay(from, locale, LONG), fmtDay(to, locale, LONG))}</p> : <p><b>{c.days}:</b> {scheduleText(schedule, t, locale)}{schedule?.start && ` · ${t.care.from} ${fmtDay(schedule.start, locale, LONG)}`}{schedule?.end && ` · ${t.care.to} ${fmtDay(schedule.end, locale, LONG)}`}</p>}
          <p className="text-sm">{r.made(fmtDay(today, locale, LONG), physioName)}</p>
        </header>
        {comment.trim() && <p dir="auto" className="whitespace-pre-wrap border-s-4 border-accent ps-3">{comment.trim()}</p>}
        {!progress && (patient.exercises.length === 0 ? <p>{t.noExercisesAssigned}</p> : (
          <ol className="flex flex-col gap-6">{patient.exercises.map((a, i) => <li key={itemKey(a)}><h3 className="mb-2 text-lg font-semibold">{i + 1}. <bdi>{nameOf(a)}</bdi> · {t[a.side]}</h3><ExerciseInfo item={a} catalog={catalog} print /></li>)}</ol>
        ))}
        {progress && (
          <>
            <p className="font-semibold">{r.sessions(sessions.length)}</p>
            {cut && <p>{r.cut}</p>}
            {sessions.length === 0 ? <p>{r.none}</p> : reps ? (
              <ol className="flex flex-col gap-6">{sessions.map((s) => <li key={s._id} className="border-t border-rule pt-3"><h3 className="font-semibold"><bdi>{nameOf(s)}</bdi> · {t[s.side]} · {fmtWhen(s.performedAt, locale, timeZone)}</h3><SessionDetail session={s} forPhysio print hideReport={!said} /></li>)}</ol>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table border border-rule text-sm">
                  <thead><tr><th scope="col">{t.thDate}</th><th scope="col">{t.thExercise}</th><th scope="col">{t.care.result}</th><th scope="col">{t.care.targetThen}</th><th scope="col">{t.care.furthestAngle}</th><th scope="col">{t.care.source}</th>{said && <th scope="col">{r.said}</th>}</tr></thead>
                  <tbody>{sessions.map((s) => { const f = sessionFacts(s, t); return (
                    <tr key={s._id}><td>{fmtWhen(s.performedAt, locale, timeZone)}</td><td><bdi>{nameOf(s)}</bdi> · {t[s.side]}</td><td>{f.text}{s.outcome && ` · ${t.care.outcome[s.outcome]}`}{f.notes.map((n) => <span key={n} className="block text-xs">{n}</span>)}</td><td><bdi dir="ltr">{s.plan?.targetAngle}°</bdi></td><td><bdi dir="ltr">{f.stats.bestAngle == null ? '–' : `${f.stats.bestAngle}°`}</bdi></td><td>{f.self ? t.care.sourceSelf : t.care.sourceCamera}</td>
                      {said && <td>{[s.painScore != null && t.histPain(s.painScore), s.difficulty && t.care.difficulty[s.difficulty]].filter(Boolean).join(' · ') || (s.incident ? '' : '–')}{s.incident && <span dir="auto" className="block">{s.incident}</span>}</td>}</tr>
                  ) })}</tbody>
                </table>
              </div>
            )}
            <p className="text-xs">{c.zoneNote(timeZone)}</p>
          </>
        )}
        <footer className="border-t border-rule pt-3 text-xs">{r.limits}</footer>
      </article>
    </div>
  )
}
