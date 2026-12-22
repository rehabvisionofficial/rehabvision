// =============================================================================
// HeroVisual.jsx — the coach's screen as a still: a photo with body points, the
// knee it is measuring, and the same readout patients see. It is a labelled
// sample and does not move: a still photo must not look like live tracking.
// The 80° is worked out from the hip, knee and ankle points in the picture.
// =============================================================================

import { Link } from 'react-router'
import { Play, Volume2 } from 'lucide-react'
import { useLang } from '../../i18n/AppLanguage'
import { useSite } from '../../i18n/site'
import { getStrings } from '../../i18n/messages'

// Photo with the knee marked. The drawing uses the photo's own pixels, so it
// stays on the knee however the picture is cropped.
export function SquatPhoto({ alt = '', eager = false, className = '', mark = true }) {
  return (
    <div className={`relative overflow-hidden bg-ink ${className}`}>
      <img src="/site/squat-1146.webp" srcSet="/site/squat-720.webp 720w, /site/squat-1146.webp 1146w" sizes="(min-width: 1024px) 600px, 100vw"
        width="1146" height="980" alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async"
        className="h-full w-full object-cover" />
      {mark && (
        <svg aria-hidden viewBox="0 0 1146 980" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
          <path d="M503 595 L418 553 A95 95 0 0 0 476 686 Z" fill="#F2B33D" fillOpacity=".38" />
          <path d="M418 553 A95 95 0 0 0 476 686" fill="none" stroke="#F2B33D" strokeWidth="6" strokeLinecap="round" />
          <circle cx="503" cy="595" r="15" fill="#F2B33D" stroke="#fff" strokeWidth="5" />
          <path d="M404 640 L318 706" stroke="#fff" strokeWidth="3" />
          <rect x="196" y="692" width="124" height="66" rx="12" fill="#102A43" />
          <text x="258" y="738" textAnchor="middle" fontSize="38" fontWeight="700" fill="#fff" direction="ltr">80°</text>
        </svg>
      )}
    </div>
  )
}

export default function HeroVisual() {
  const { lang } = useLang()
  const s = useSite().hero
  const cue = getStrings(lang).speech.good
  return (
    <figure className="overflow-hidden rounded-2xl bg-ink text-white shadow-lift">
      <div className="relative">
        <SquatPhoto eager alt={s.alt} className="aspect-[1146/900]" />
        <p className="site-tag absolute start-4 top-4">{s.sample}</p>
      </div>
      <figcaption>
        <dl className="grid grid-cols-3 divide-x divide-white/15 rtl:divide-x-reverse">
          {[[s.knee, '80°'], [s.target, '90°'], [s.reps, s.of(4, 5)]].map(([label, value]) => (
            <div key={label} className="flex min-w-0 flex-col justify-between gap-1 px-3 py-4 sm:px-5">
              <dt className="break-words text-xs text-white/75 [hyphens:auto] sm:text-sm">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums sm:text-3xl">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-white/15 px-3 py-3 sm:px-5">
          <p className="flex items-center gap-2 text-sm"><Volume2 aria-hidden className="h-4 w-4 shrink-0 text-amber" /> <span className="sr-only">{s.coach}: </span>“{cue}”</p>
          <Link to="/try?mode=sample" className="inline-flex min-h-[2.75rem] items-center gap-2 text-sm font-semibold underline decoration-white/40 underline-offset-4 hover:decoration-white">
            <Play aria-hidden className="h-4 w-4 fill-current" /> {s.watch}
          </Link>
        </div>
      </figcaption>
    </figure>
  )
}
