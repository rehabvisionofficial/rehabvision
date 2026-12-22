// Program.jsx — the patient's plan now and every published version; editing opens Builder.jsx
import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { ResourcePicker } from '../components/ExerciseResources'
import ExerciseInfo from '../patient/ExerciseInfo'
import PlanDiff from '../program/PlanDiff'
import { diffPlans } from '../program/diff'
import { angles, dose, fmtDay, scheduleText } from '../program/format'
import { itemKey } from '../program/schedule'
import Builder from './Builder'

const day = { day: 'numeric', month: 'short', year: 'numeric' }

export default function Program({ data, catalog, nameOf, reload, editing, setEditing }) {
  const { t, locale } = useLang()
  const c = t.clinic
  const [source, setSource] = useState(null) // an earlier version to start from
  const { patient, versions } = data
  if (editing) return catalog ? <Builder data={data} catalog={catalog} nameOf={nameOf} source={source} onDone={() => { setSource(null); setEditing(false); reload() }} onClose={() => { setSource(null); setEditing(false) }} /> : <div className="skeleton h-64" aria-label={t.loading} />
  const { program, exercises } = patient
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="plan-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 id="plan-title" className="section-title mb-0">{c.currentPlan}</h3>
          <button className="btn-primary" onClick={() => setEditing(true)} data-tour="edit-exercises"><Pencil aria-hidden /> {t.editExercises}</button>
        </div>
        {exercises.length === 0 ? <p className="text-sm">{t.noExercisesAssigned}</p> : (
          <>
            <p className="mb-3 text-sm"><b className="text-ink">{c.days}:</b> {scheduleText(program?.schedule, t, locale)}{program?.schedule?.start && ` · ${t.care.from} ${fmtDay(program.schedule.start, locale, day)}`}{program?.schedule?.end && ` · ${t.care.to} ${fmtDay(program.schedule.end, locale, day)}`}</p>
            <ol className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">
              {exercises.map((a) => (
                <li key={itemKey(a)} className="p-4">
                  <details>
                    <summary className="text-ink"><span className="inline-block max-w-[calc(100%-2rem)] align-top"><bdi>{nameOf(a)}</bdi> · {t[a.side]}<span className="block text-sm font-normal text-body">{dose(a, t)} · {angles(a, t)} · {c.group.range} <bdi dir="ltr">{a.permittedMin}°–{a.permittedMax}°</bdi></span></span></summary>
                    <div className="mt-3 flex flex-col gap-3"><ExerciseInfo item={a} catalog={catalog} /><ResourcePicker exerciseId={a.exerciseId} /></div>
                  </details>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
      <section aria-labelledby="versions-title">
        <h3 id="versions-title" className="section-title">{c.versions}</h3>
        {versions.length === 0 ? <p className="text-sm">{c.versionsNone}</p> : (
          <ul className="flex flex-col divide-y divide-rule rounded-3xl bg-white ring-1 ring-rule">
            {versions.map((v, i) => (
              <li key={v._id} className="p-4">
                <details>
                  <summary className="text-ink"><span className="inline-block max-w-[calc(100%-2rem)] align-top">{c.version(v.version)}{v.version === program?.version && <span className="pill-ok ms-2 text-xs">{t.care.current}</span>}<span className="block text-sm font-normal text-body">{fmtDay(v.effectiveFrom, locale, day)} · {scheduleText(v.schedule, t, locale)}</span></span></summary>
                  <div className="mt-3 flex flex-col gap-3">
                    {v.message && <q dir="auto" className="text-sm">{v.message}</q>}
                    <PlanDiff changes={diffPlans(versions[i + 1]?.exercises, v.exercises)} name={nameOf} />
                    <button className="btn-secondary self-start" onClick={() => { setSource(v); setEditing(true) }}>{c.useVersion}</button>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
