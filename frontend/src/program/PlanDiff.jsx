// The differences between two plans in words (diff.js). name(item) -> exercise name
import { ArrowRight, TriangleAlert } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'

const DEG = ['startAngle', 'targetAngle', 'permittedMin', 'permittedMax']

export default function PlanDiff({ changes, name }) {
  const { t } = useLang()
  const c = t.care
  const show = (f, v) => (v === '' ? '–' : DEG.includes(f) ? <bdi dir="ltr">{v}°</bdi> : f === 'restSeconds' ? c.seconds(v) : <bdi>{v}</bdi>)
  if (!changes.length) return <p className="text-sm">{c.noChanges}</p>
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {changes.map((d) => (
        <li key={`${d.kind}:${d.item.exerciseId}:${d.item.side}`} className="rounded-2xl bg-paper px-4 py-3">
          <p className="font-semibold text-ink">{c.change[d.kind]}: <bdi>{name(d.item)}</bdi> · {t[d.item.side]}</p>
          {d.fields?.map(([f, from, to]) => (
            <p key={f} className="flex flex-wrap items-center gap-1.5"><span className="text-muted">{c.field[f]}:</span> {show(f, from)} <ArrowRight aria-label={c.becomes} className="h-3.5 w-3.5 rtl:-scale-x-100" /> <b className="text-ink">{show(f, to)}</b></p>
          ))}
          {(d.turned || d.otherSide) && <p className="mt-1 flex items-center gap-1.5 font-semibold text-amber-ink"><TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />{d.turned ? c.turned : c.otherSide}</p>}
        </li>
      ))}
    </ul>
  )
}
