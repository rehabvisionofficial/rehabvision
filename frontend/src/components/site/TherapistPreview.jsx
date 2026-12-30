// =============================================================================
// TherapistPreview.jsx — a sample physiotherapist workspace anyone can click
// through without an account. The patients are made up (siteLogic.js), every
// change lives in this component only, and it never calls the API. It shows
// only what the real app does: who needs attention, sessions with each
// repetition, the plan's target and repetitions, and the patient's view.
// The real, complete demo is /demo and still needs an account.
// =============================================================================

import { useState } from 'react'
import { Link } from 'react-router'
import { Minus, Plus, RotateCcw, TriangleAlert } from 'lucide-react'
import RepChart from '../RepChart'
import { getStrings } from '../../i18n/messages'
import { useLang } from '../../i18n/AppLanguage'
import { useSite } from '../../i18n/site'
import { SAMPLE_PATIENTS, attentionReasons, targetLimits } from './siteLogic'

const startPlans = () => Object.fromEntries(SAMPLE_PATIENTS.map((p) => [p.id, p.plan]))

export default function TherapistPreview({ intro = true }) {
  const { t, lang, locale } = useLang()
  const s = useSite().ws
  const names = getStrings(lang).exercises
  const [id, setId] = useState('karim') // the one who needs attention
  const [plans, setPlans] = useState(startPlans)
  const [picked, setPicked] = useState(0) // which session's chart is shown
  const [said, setSaid] = useState('')

  const patient = SAMPLE_PATIENTS.find((p) => p.id === id)
  const plan = plans[id]
  const reasons = attentionReasons(patient.sessions)
  const shown = patient.sessions[picked]
  const reported = patient.sessions.find((x) => x.note)
  const ago = (days) => new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-days, 'day')

  const choose = (next) => { setId(next); setPicked(0); setSaid('') }
  const change = (part) => setPlans({ ...plans, [id]: { ...plan, ...part } })
  const reset = () => { setPlans(startPlans()); choose('karim'); setSaid(s.resetDone) }

  return (
    <section id="therapists" className="site-section">
      <span id="demo" className="site-anchor" />
      <div className="site-wrap">
        <h2 className={intro ? 'site-h2 max-w-3xl' : 'sr-only'}>{s.title}</h2>
        <p className={`site-lead ${intro ? 'mt-4' : ''}`}>{s.text}</p>

        <div className={`overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-ink/10 ${intro ? 'mt-10' : 'mt-5'}`}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-4 py-3 sm:px-6">
            <span className="site-tag bg-amber-tint text-amber-ink">{s.sample}</span>
            <p className="min-w-0 flex-1 basis-60 text-sm text-muted max-sm:order-last max-sm:basis-full">{s.sampleNote}</p>
            <button type="button" className="btn-ghost -me-2 max-sm:ms-auto" onClick={reset}><RotateCcw aria-hidden /> {s.reset}</button>
            <p role="status" className="sr-only">{said}</p>
          </div>

          <div className="grid lg:grid-cols-[17rem_minmax(0,1fr)]">
            <div className="border-b border-rule bg-mist p-3 sm:p-4 lg:border-b-0 lg:border-e">
              <h3 className="px-2 pb-2 text-sm font-semibold text-muted">{s.patients}</h3>
              <ul className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
                {SAMPLE_PATIENTS.map((p) => {
                  const flagged = attentionReasons(p.sessions).length > 0
                  return (
                    <li key={p.id}>
                      <button type="button" aria-pressed={p.id === id} onClick={() => choose(p.id)}
                        className={`flex h-full w-full flex-col items-start gap-0.5 rounded-xl px-3 py-2.5 text-start transition ${p.id === id ? 'bg-white shadow-soft ring-2 ring-accent' : 'hover:bg-white'}`}>
                        <span className="font-semibold"><bdi>{p.name}</bdi></span>
                        <span className="text-sm leading-snug text-muted max-sm:hidden">{names[p.plan.exerciseId]}</span>
                        <span className={`mt-1 flex items-center max-w-full gap-1.5 text-start text-sm font-semibold leading-snug ${flagged ? 'text-amber-ink' : 'text-accent-hover'}`}>
                          {flagged && <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />}<span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{flagged ? s.attention : s.onTrack}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>

            <div className="grid min-w-0 gap-8 p-4 sm:p-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <div className="flex min-w-0 flex-col gap-5">
                <div>
                  <h3 className="text-2xl font-semibold"><bdi>{patient.name}</bdi></h3>
                  <p className="text-muted">{names[plan.exerciseId]} · {t[plan.side]}</p>
                </div>

                {reasons.length > 0 && (
                  <div className="rounded-xl bg-amber-tint px-4 py-3 text-sm text-amber-ink">
                    <p className="font-semibold">{s.why}</p>
                    <ul className="mt-1 list-disc ps-5">
                      {reasons.map(([key, n]) => <li key={key}>{key === 'quiet' ? t.care.reason.quiet : t[key](n)}</li>)}
                    </ul>
                  </div>
                )}

                {shown ? (
                  <div className="flex flex-col gap-4">
                    <div>
                      <h4 className="font-semibold">{s.history}</h4>
                      <p className="text-sm text-muted">{s.pickSession}</p>
                    </div>
                    <ul className="divide-y divide-rule overflow-hidden rounded-xl ring-1 ring-rule">
                      {patient.sessions.map((x, i) => (
                        <li key={x.daysAgo}>
                          <button type="button" aria-pressed={i === picked} onClick={() => setPicked(i)}
                            className={`flex min-h-[2.75rem] w-full flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-4 py-2 text-start text-sm transition -outline-offset-4 ${i === picked ? 'bg-accent-tint' : 'hover:bg-mist'}`}>
                            <span className="min-w-[6.5rem] font-semibold first-letter:uppercase">{ago(x.daysAgo)}</span>
                            <span>{s.counted(x.reps.length, x.plan.reps)}</span>
                            <span className={x.painScore >= 7 ? 'font-semibold text-danger' : 'text-muted'}>{s.painOf(x.painScore)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <RepChart key={`${id}${picked}`} peaks={shown.peaks} reps={shown.reps} plan={shown.plan} />
                    {reported && (
                      <p className="border-s-4 border-amber ps-4 text-sm"><span className="block text-muted">{s.reported} · {ago(reported.daysAgo)}</span> “{s[reported.note]}”</p>
                    )}
                  </div>
                ) : <p className="text-muted">{s.noHistory}</p>}
              </div>

              <div className="flex min-w-0 flex-col gap-6 xl:border-s xl:border-rule xl:ps-8">
                <div className="flex flex-col gap-3">
                  <h4 className="font-semibold">{s.plan}</h4>
                  <Stepper label={s.targetAngle} value={plan.targetAngle} unit="°" step={5} limits={targetLimits(plan)} onChange={(targetAngle) => change({ targetAngle })} />
                  <Stepper label={s.reps} value={plan.reps} step={1} limits={[1, 30]} onChange={(reps) => change({ reps })} />
                  <p className="text-sm text-muted">{s.planNote}</p>
                </div>
                <div className="rounded-xl bg-mist p-4">
                  <h4 className="text-sm font-semibold text-muted">{s.patientView}</h4>
                  <p className="mt-3 text-lg font-semibold leading-snug">{names[plan.exerciseId]}</p>
                  <p aria-live="polite" className="mt-1 font-semibold text-accent-hover">{t.repsFromTo(plan.reps, plan.startAngle, plan.targetAngle)}</p>
                  <p className="mt-3 text-sm text-danger"><b>{t.stopIf}</b> {s[patient.stop]}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 grid items-center gap-x-10 gap-y-4 lg:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-wrap gap-3">
            <Link to="/for-physiotherapists#pilot" className="btn-primary btn-lg whitespace-normal">{s.apply}</Link>
            <Link to="/register?role=physio" className="btn-secondary btn-lg whitespace-normal">{s.create}</Link>
          </div>
          <p className="text-sm text-muted"><Link to="/demo" className="link inline-block py-1">{s.full}</Link><br />{s.fullNote}</p>
        </div>
      </div>
    </section>
  )
}

function Stepper({ label, value, unit = '', step, limits: [min, max], onChange }) {
  const set = (v) => onChange(Math.min(max, Math.max(min, v)))
  const button = (delta, Icon) => (
    <button type="button" aria-label={`${label} ${delta > 0 ? '+' : '−'}${step}${unit}`} disabled={delta > 0 ? value >= max : value <= min} onClick={() => set(value + delta)}
      className="grid h-11 w-11 place-items-center rounded-lg text-ink transition hover:bg-accent-tint disabled:opacity-35">
      <Icon aria-hidden className="h-4 w-4" />
    </button>
  )
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-3">
      <span className="min-w-0 text-sm">{label}</span>
      <div dir="ltr" className="flex shrink-0 items-center rounded-xl ring-1 ring-ink/15">
        {button(-step, Minus)}
        <output className="w-14 text-center text-lg font-semibold tabular-nums">{value}{unit}</output>
        {button(step, Plus)}
      </div>
    </div>
  )
}
