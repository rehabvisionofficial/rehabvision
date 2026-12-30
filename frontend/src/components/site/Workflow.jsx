// =============================================================================
// Workflow.jsx — "how it works" in three stages, each shown with a small piece
// of the product: the plan, the coach, the results.
// =============================================================================

import { useSite } from '../../i18n/site'
import { useLang } from '../../i18n/AppLanguage'
import { SAMPLE_PATIENTS } from './siteLogic'
import { getStrings } from '../../i18n/messages'

export default function Workflow() {
  const { t, lang } = useLang()
  const site = useSite()
  const s = site.how
  const exercise = getStrings(lang).exercises
  const maya = SAMPLE_PATIENTS[0]
  const last = maya.sessions[0]
  const row = (label, value) => (
    <div className="flex items-baseline justify-between gap-4 border-b border-rule py-2 last:border-0">
      <dt className="text-muted">{label}</dt><dd className="text-end font-semibold">{value}</dd>
    </div>
  )

  const pictures = [
    <div key="plan" className="site-shot p-5">
      <p className="font-semibold">{exercise[maya.plan.exerciseId]}</p>
      <dl className="mt-2 text-sm">
        {row(site.ws.targetAngle, '90°')}
        {row(s.safeRange, <bdi dir="ltr">0°–90°</bdi>)}
        {row(site.ws.reps, 10)}
        {row(s.stop, s.stopText)}
      </dl>
    </div>,
    <div key="coach" className="site-shot relative">
      {/* the body points and the 53° are part of this picture, so nothing is drawn over it */}
      <img src="/site/curl-960.webp" alt="" width="960" height="600" loading="lazy" decoding="async" className="h-full min-h-[13rem] w-full object-cover object-[40%_50%]" />
      <p className="absolute bottom-3 right-3 rounded-lg bg-ink/90 px-3 py-2 text-xs font-semibold text-white lg:text-sm">{site.hero.estimate}</p>
    </div>,
    <div key="results" className="site-shot flex flex-col gap-3 p-5 text-sm">
      <p className="text-base font-semibold"><bdi>Maya H.</bdi></p>
      <p><span className="text-3xl font-semibold tabular-nums"><bdi dir="ltr">{last.reps.length}/{last.plan.reps}</bdi></span> <span className="text-muted">{s.reached}</span></p>
      <div dir="ltr" aria-hidden className="flex h-14 items-end gap-1">
        {last.peaks.map((p, i) => <span key={i} className="flex-1 rounded-t-sm bg-accent" style={{ height: `${p}%` }} />)}
      </div>
      <p className="text-muted">{s.pain}: <b className="text-ink"><bdi dir="ltr">1/10</bdi></b></p>
    </div>,
  ]

  return (
    <section id="how" className="site-section bg-white">
      <span id="features" className="site-anchor" />
      <div className="site-wrap">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h2 className="site-h2 max-w-3xl">{s.title}</h2>
          <p className="site-tag bg-amber-tint text-amber-ink">{t.pub.sample}</p>
        </div>
        <ol className="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-3">
          {s.stages.map(([title, text], i) => (
            <li key={title} className="flex flex-col">
              {/* on phones the photo is left out, to keep the page short */}
              <div className={`mb-6 md:h-[15rem] [&>*]:h-full ${i === 1 ? 'max-md:hidden' : ''}`}>{pictures[i]}</div>
              <h3 className="flex items-baseline gap-3 text-xl font-semibold"><span aria-hidden className="tabular-nums text-accent">{i + 1}</span> {title}</h3>
              <p className="mt-2 text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
