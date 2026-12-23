// =============================================================================
// PricingSection.jsx — the three plans, with quote(), the same price the backend
// charges by: a number of patients picks the smallest plan that fits. An estimate only:
// the plan is chosen in the account, so nothing here is sent anywhere.
// =============================================================================

import { useId, useState } from 'react'
import { Link } from 'react-router'
import { PLANS, quote } from '../../billing/pricing'
import { useLang } from '../../i18n/AppLanguage'
import { useSite } from '../../i18n/site'
import { MAX_PATIENTS, money, patientCount, planFor } from './siteLogic'

export default function PricingSection() {
  const { t } = useLang()
  const s = useSite().pricing
  const id = useId()
  const [plan, setPlan] = useState('starter')
  const [text, setText] = useState('10') // active patients, as typed

  const patients = patientCount(text)
  const { maxPatients } = PLANS[plan]
  const fits = patients && patients <= maxPatients
  const q = quote({ plan })

  const typePatients = (e) => {
    setText(e.target.value)
    const n = patientCount(e.target.value)
    if (n) setPlan(planFor(n))
  }

  return (
    <section id="pricing" className="site-section bg-white">
      <div className="site-wrap">
        <h2 className="site-h2 max-w-3xl">{s.title}</h2>
        <p className="site-lead mt-4">{s.text}</p>

        <div className="mt-10 flex max-w-sm flex-col gap-1.5">
          <label htmlFor={`${id}p`} className="text-sm font-semibold">{s.patients} <span className="font-normal text-muted">({s.patientsHelp})</span></label>
          <input id={`${id}p`} className="field" type="number" inputMode="numeric" min="1" max={MAX_PATIENTS} value={text} onChange={typePatients}
            aria-invalid={!patients} aria-describedby={patients ? undefined : `${id}e`} />
          {!patients && <p id={`${id}e`} className="field-error">{s.badCount}</p>}
        </div>

        <fieldset className="mt-8">
          <legend className="sr-only">{s.choose}</legend>
          <div className="grid gap-3 md:grid-cols-3 md:gap-4">
            {Object.entries(PLANS).map(([key, p]) => (
              <label key={key} className="site-plan">
                <span className="flex items-center justify-between gap-3">
                  <span className="text-xl font-semibold">{t.plans[key]}</span>
                  <input type="radio" name={`${id}plan`} value={key} checked={plan === key} onChange={() => setPlan(key)} />
                </span>
                <span className="mt-1 text-3xl font-semibold tabular-nums md:mt-3 md:text-4xl"><bdi dir="ltr">{money(p.price)}</bdi><span className="text-base font-medium text-muted">{t.perMonth}</span></span>
                <span className="mt-1 font-semibold md:mt-4 md:border-t md:border-rule md:pt-4 first-letter:uppercase">{t.upToPatients(p.maxPatients)}</span>
                <span className="text-muted first-letter:uppercase">{t.exercisesPerPatient(p.maxExercises)}</span>
                <span className="mt-3 text-sm text-muted max-md:hidden">{s.about[key]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-4 flex flex-col gap-5 rounded-2xl bg-accent-tint p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
          <div role="status" className="min-w-0">
            <p className="text-2xl font-semibold"><span className="sr-only">{s.estimate}: </span>{t.plans[plan]}, <bdi dir="ltr">{money(q.monthly)}</bdi>{t.perMonth}</p>
            <p className="mt-1">{!patients || fits
              ? (patients && patients < maxPatients ? s.each(money(Math.round((q.monthly / patients) * 100) / 100), patients) : s.full(money(Math.round((q.monthly / maxPatients) * 100) / 100), maxPatients))
              : <strong className="text-danger">{s.tooMany(maxPatients, t.plans[plan])}</strong>}</p>
          </div>
          <Link to="/register?role=physio" className="btn-primary btn-lg shrink-0 whitespace-normal text-center">{t.pub.newPhysio}</Link>
        </div>

        <div className="mt-6 grid gap-x-12 gap-y-6 lg:grid-cols-2">
          <div className="text-sm text-muted">
            <p>{t.annualNote}</p>
            <p className="mt-3">{s.fine}</p>
            <Link to="/pricing" className="link mt-2 inline-block py-1">{s.policy}</Link>
          </div>
          <div>
            <h3 className="text-xl font-semibold">{s.aid}</h3>
            <p className="mt-2 text-muted">{s.aidText}</p>
            <details className="mt-2">
              <summary className="py-2">{s.aidMore}</summary>
              <ul className="mt-2 flex flex-col gap-3">
                {Object.entries(t.trackTitles).map(([k, [title, text]]) => (
                  <li key={k}><span className="font-semibold">{title}</span><span className="block text-sm text-muted">{text}</span></li>
                ))}
              </ul>
            </details>
          </div>
        </div>
      </div>
    </section>
  )
}
