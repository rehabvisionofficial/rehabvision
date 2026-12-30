// =============================================================================
// ExerciseInfo.jsx — one exercise of a program as the patient sees it: name, side,
// amount, the physio's instructions, when to stop, how to do it, and media.
// Used on Today, before each exercise, in the physio's "patient view" and in print.
// =============================================================================

import { TriangleAlert } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { ResourceList } from '../components/ExerciseResources'
import ExerciseDemo from '../show/ExerciseDemo'
import { exerciseName, howTo } from './names'
import { choiceOf } from '../shared/motion.js'

export function ExerciseTitle({ item, catalog, className = 'text-lg font-bold leading-snug text-ink' }) {
  const { t, lang } = useLang()
  const custom = item.exerciseId.startsWith('custom:')
  return <span className={className} {...(custom ? { lang: item.lang, dir: 'auto' } : {})}>{exerciseName(item, { lang, t, catalog })}</span>
}

export function Dose({ item }) {
  const { t } = useLang()
  const c = t.care
  return (
    <span className="flex flex-wrap gap-2">
      <span className="chip bg-accent-tint text-accent-hover">{t[choiceOf(item)]}</span>
      <span className="chip">{c.dose(item.sets ?? 1, item.reps)}</span>
      <span className="chip"><bdi>{c.fromTo(item.startAngle, item.targetAngle)}</bdi></span>
      {item.sets > 1 && item.restSec > 0 && <span className="chip">{c.rest(item.restSec)}</span>}
    </span>
  )
}

export function StopWhen({ item }) {
  const { t } = useLang()
  return (
    <div className="flex items-start gap-2.5 rounded-2xl bg-danger-tint px-4 py-3 text-sm text-danger">
      <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <p><b className="block">{t.care.whenToStop}</b> <bdi className="whitespace-pre-line">{item.stopCriteria}</bdi></p>
    </div>
  )
}

export function HowTo({ item, catalog }) {
  const { t, lang } = useLang()
  const how = howTo(item, { lang, catalog })
  if (!how) return null
  return (
    <div lang={how.lang} dir={how.lang ? 'auto' : undefined} className="text-start leading-relaxed">
      <p>{how.setup}</p>
      <ol className="my-2 list-decimal space-y-1 ps-5 marker:font-semibold marker:text-accent">{how.form.map((line) => <li key={line}>{line}</li>)}</ol>
      {how.camera && <p className="text-sm text-muted">{t.cxCamera}: {how.camera}</p>}
    </div>
  )
}

export default function ExerciseInfo({ item, catalog, resources, open = false }) {
  const { t, lang } = useLang()
  const c = t.care
  const english = !item.exerciseId.startsWith('custom:') && lang !== 'en' && howTo(item, { lang, catalog })?.lang === 'en' // no translation yet: say so
  const entry = catalog?.exercises?.find((e) => e.id === item.exerciseId)
  const equipment = item.equipment ?? entry?.equipment
  const hold = item.recognition?.holdSec ?? item.holdSeconds ?? entry?.hold_seconds
  const media = resources?.[item.exerciseId]
  return (
    <div className="flex flex-col gap-3">
      <ExerciseDemo item={item} catalog={catalog} />
      <Dose item={item} />
      {item.instructions && <p className="rounded-2xl bg-info-tint px-4 py-3 text-sm text-ink"><b className="block">{c.instructions}</b> <bdi className="whitespace-pre-line">{item.instructions}</bdi></p>}
      <StopWhen item={item} />
      {(equipment || hold > 0) && (
        <p className="flex flex-wrap gap-2 text-sm">
          {equipment && <span className="chip whitespace-normal">{c.equipment}: <bdi lang={item.lang}>{equipment}</bdi></span>}
          {hold > 0 && <span className="chip">{c.holdFor(hold)}</span>}
        </p>
      )}
      <details open={open} className="rounded-2xl bg-paper px-4 py-3 text-sm [&[open]>summary]:mb-2">
        <summary>{t.howToDoIt} {english && <span className="font-normal text-muted">{t.instructionsInEnglish}</span>}</summary>
        <HowTo item={item} catalog={catalog} />
      </details>
      {media && (
        <details className="rounded-2xl bg-paper px-4 py-3 text-sm [&[open]>summary]:mb-2">
          <summary>{t.rsWatch}</summary>
          <ResourceList resources={media} />
        </details>
      )}
    </div>
  )
}
