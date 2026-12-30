// =============================================================================
// PrintViews.jsx — a program for the patient and a progress report, for paper or
// "save as PDF" with the browser's own print window (nothing is sent anywhere).
// Private notes are not part of the data used here.
// =============================================================================

import { useEffect, useState } from 'react'
import { ArrowLeft, LoaderCircle, Printer } from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { sessionStats } from '../../pose/sessionStats'
import { exerciseName } from '../../care/names'
import { longDay, mediumDay, scheduleText, when } from '../../care/text'
import { Dose, HowTo, StopWhen } from '../../care/ExerciseInfo'
import { addDays, sessionDay, versionOn } from '../../shared/schedule.js'
import { choiceOf } from '../../shared/motion.js'

function Sheet({ title, w, onClose, options, children }) {
  const { user } = useAuth()
  const { t, locale } = useLang()
  const c = t.care.print
  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-col gap-4">
        <div className="flex flex-wrap gap-2"><button className="btn-ghost -ms-3" onClick={onClose}><ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {t.care.back}</button><button className="btn-primary" onClick={() => window.print()}><Printer aria-hidden /> {c.go}</button></div>
        {options}
        <p className="text-sm text-muted">{c.noPrivate}</p>
      </div>
      <article className="print-sheet">
        <header className="mb-6 border-b-2 border-ink pb-4">
          <p className="text-sm font-bold text-accent" dir="ltr">RehabVision</p>
          <h1 className="text-2xl font-bold">{title}</h1>
          <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-sm">{[[c.patient, w.patient.name], [c.by, user.name], [c.printed, when(new Date(), locale)]].map(([k, v]) => <div key={k} className="flex gap-1.5"><dt className="text-muted">{k}:</dt><dd className="font-semibold"><bdi>{v}</bdi></dd></div>)}</dl>
        </header>
        {children}
      </article>
    </div>
  )
}

function Exercises({ p, catalog, how = true }) {
  const { t, lang, locale } = useLang()
  return (
    <>
      <p className="mb-4">{p.effectiveFrom && `${t.care.print.valid} ${longDay(p.effectiveFrom, locale)} · `}{scheduleText(p.schedule, { t, locale })}{p.version > 0 && ` · ${t.care.versionN(p.version)}`}</p>
      <ol className="flex flex-col gap-5">{p.exercises.map((a, i) => (
        <li key={`${a.exerciseId}${a.side}`} className="keep flex flex-col gap-2 border-b border-rule pb-5"><h2 className="text-lg font-bold"><bdi>{i + 1}. {exerciseName(a, { t, lang, catalog })}</bdi></h2>
          <Dose item={a} />{a.instructions && <p><b>{t.care.instructions}:</b> <bdi>{a.instructions}</bdi></p>}<StopWhen item={a} />{how && <HowTo item={a} catalog={catalog} />}</li>
      ))}</ol>
    </>
  )
}

export function PrintProgram({ workspace: w, catalog, onClose }) {
  const { t } = useLang()
  return <Sheet title={t.care.print.programTitle} w={w} onClose={onClose}><Exercises p={w.programs.at(-1)} catalog={catalog} /></Sheet>
}

export function PrintReport({ workspace: w, catalog, onClose }) {
  const { t, tr, lang, locale } = useLang()
  const c = t.care
  const [from, setFrom] = useState(addDays(w.today, -28))
  const [to, setTo] = useState(w.today)
  const [show, setShow] = useState({ pain: true, notes: true, plan: true })
  const [data, setData] = useState({ sessions: w.sessions, more: w.more })
  const [error, setError] = useState('')
  const day = (s) => sessionDay(s, w.timeZone)
  const missing = data.more && data.sessions.length > 0 && day(data.sessions.at(-1)) >= from
  // Older results are fetched until the whole period is there
  useEffect(() => {
    if (!missing || error) return
    let on = true
    api(`/physio/patients/${w.patient._id}/results?before=${encodeURIComponent(data.sessions.at(-1).performedAt)}`)
      .then((d) => on && setData((x) => ({ sessions: [...x.sessions, ...d.sessions], more: d.more }))).catch((e) => on && setError(e.message))
    return () => { on = false }
  }, [missing, data, error, w.patient._id])
  const list = data.sessions.filter((s) => day(s) >= from && day(s) <= to).reverse()
  const plan = versionOn(w.programs, w.today)
  const options = (
    <div className="card flex flex-wrap items-end gap-4 p-4">
      <label className="field-label text-ink">{c.filterFrom}<input type="date" className="field-sm" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
      <label className="field-label text-ink">{c.filterTo}<input type="date" className="field-sm" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
      <fieldset className="flex flex-wrap gap-4 text-sm font-medium text-ink"><legend className="mb-1.5 font-semibold">{c.print.include}</legend>{[['pain', c.print.incPain], ['notes', c.print.incNotes], ['plan', c.print.incPlan]].map(([k, label]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} /> {label}</label>)}</fieldset>
    </div>
  )
  return (
    <Sheet title={c.print.reportTitle} w={w} onClose={onClose} options={options}>
      <p className="mb-4 font-semibold">{c.print.range}: {mediumDay(from, locale)} – {mediumDay(to, locale)}</p>
      {error ? <p role="alert" className="alert-error no-print">{c.loadFailed} {tr(error)}</p> : missing ? <p className="flex items-center gap-2"><LoaderCircle aria-hidden className="animate-spin" /> {t.loading}</p> : list.length === 0 ? <p>{c.print.none}</p> : (
        <div className="overflow-x-auto"><table className="data-table text-sm">
          <thead><tr>{[c.thDate, c.filterExercise, c.thReps, c.thReached, c.thBest, c.thTarget, ...(show.pain ? [c.pain, c.difficultyLabel] : [])].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{list.map((s) => {
            const x = sessionStats(s)
            const hand = s.source === 'self_report'
            return [
              <tr key={s._id}><td>{when(s.performedAt, locale)}</td><td><bdi>{exerciseName(s, { t, lang, catalog })} · {t[choiceOf(s)]}</bdi>{s.endReason && s.endReason !== 'finished' && ` · ${c.ended[s.endReason]}`}{hand && ` · ${c.byHand}`}</td>
                <td>{hand ? '–' : <bdi dir="ltr">{x.total} / {x.planned ?? '–'}</bdi>}</td><td>{hand || !x.total ? '–' : x.good}</td><td>{x.bestAngle == null ? '–' : `${x.bestAngle}°`}</td><td>{s.plan?.targetAngle}°</td>
                {show.pain && <><td>{s.painScore == null ? c.noAnswer : `${s.painScore}/10`}</td><td>{s.difficulty ? c.difficulty[s.difficulty] : c.noAnswer}</td></>}</tr>,
              show.notes && (s.incident || s.note) && <tr key={`${s._id}n`}><td /><td colSpan={7}>{s.incident && <p><b>{c.problem}:</b> <bdi>{s.incident}</bdi></p>}{s.note && <p><b>{c.note}:</b> <bdi>{s.note}</bdi></p>}</td></tr>,
            ]
          })}</tbody>
        </table></div>
      )}
      <p className="keep mt-4 text-sm text-muted">{c.print.limits}</p>
      {show.plan && plan?.exercises.length > 0 && <section className="mt-8"><h2 className="mb-2 text-xl font-bold">{c.currentProgram}</h2><Exercises p={plan} catalog={catalog} how={false} /></section>}
    </Sheet>
  )
}
