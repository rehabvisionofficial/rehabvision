// =============================================================================
// parts.jsx — small pieces of the Physiotherapists page, shared by the
// patient pages, the physio's preview and the admin page: photo/initials,
// stars, the "4.7 ★ · 23 ratings" / "New" badge, the "Featured" ribbon, the
// star picker (with its pop animation) and a light confetti burst.
// All animation respects "reduce motion" (index.css + no confetti at all).
// =============================================================================

import { useId, useMemo, useState } from 'react'
import { Award, Sparkles, Star } from 'lucide-react'
import { photoUrl } from '../../api'
import { useLang } from '../../i18n/AppLanguage'

export const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

const initialsOf = (name = '') => name.split(/\s+/).filter(Boolean).map((w) => [...w][0]).slice(0, 2).join('').toUpperCase()

export function Avatar({ name, photoKey, size = 'h-14 w-14 text-lg', className = '' }) {
  const { t } = useLang()
  const [broken, setBroken] = useState(false)
  const src = photoUrl(photoKey)
  return (
    <span className={`avatar ${size} ${className}`}>
      {src && !broken
        ? <img src={src} alt={t.photoAlt(name)} loading="lazy" decoding="async" width="512" height="512" onError={() => setBroken(true)} />
        : <span aria-hidden>{initialsOf(name)}</span>}
    </span>
  )
}

// Read-only stars (rounded to the nearest whole star)
export function StarsStatic({ value, label }) {
  const full = Math.round(value)
  return (
    <span className="stars-static" role="img" aria-label={label} dir="ltr">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={i <= full ? 'fill-amber' : 'fill-transparent text-amber-ink/40'} />
      ))}
    </span>
  )
}

// "4.7 ★ · 23 ratings", or "New" until there are 3 ratings
export function RatingBadge({ rating, className = '' }) {
  const { t, locale } = useLang()
  if (!rating || rating.isNew) {
    return <span className={`pill-quiet text-xs ${className}`} title={t.ratingNewHelp}>{t.ratingNew}</span>
  }
  const avg = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(rating.avg)
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold text-ink ${className}`} aria-label={t.ratingAria(avg, rating.count)}>
      <Star aria-hidden className="h-4 w-4 fill-amber text-amber" />
      <span aria-hidden>{t.ratingLine(avg, rating.count).replace(' ★', '')}</span>
    </span>
  )
}

// The gold ribbon across the top of a featured physio's card and profile.
// Featuring is always labelled in words ("Featured in Beirut"), not only by
// colour (see the Terms). A light sweep crosses it twice, only without
// "reduce motion" (index.css .featured-banner).
export function FeaturedBanner({ region, className = '' }) {
  const { t } = useLang()
  return (
    <p className={`featured-banner ${className}`}>
      <span className="featured-banner-icon" aria-hidden><Award /></span>
      <span className="min-w-0 truncate">{region && t.regions[region] ? t.featuredIn(t.regions[region]) : t.featuredBadge}</span>
      <Sparkles aria-hidden className="featured-banner-spark" />
    </p>
  )
}

// Star picker: a radio group. Hover/focus previews, choosing pops the stars one
// by one, and the chosen count is announced to screen readers.
export function StarInput({ value, onChange, sweep = false, disabled = false }) {
  const { t } = useLang()
  const name = useId()
  const [hover, setHover] = useState(0)
  const shown = hover || value
  return (
    <div>
      <div role="radiogroup" aria-label={t.rateStarsLabel} className="star-input" data-sweep={sweep} dir="ltr"
        onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          // a star that turns on gets the pop animation (index.css), one after another via --i
          <label key={n} data-on={n <= shown} style={{ '--i': n }}
            onMouseEnter={() => !disabled && setHover(n)}>
            <input type="radio" className="sr-only" name={name} value={n} checked={value === n} disabled={disabled}
              onChange={() => onChange(n)} aria-label={t.starLabel(n)} />
            <Star aria-hidden />
          </label>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{value ? t.starsChosen(value) : ''}</p>
    </div>
  )
}

// ~1 s burst of teal/amber pieces. Nothing at all with "reduce motion".
export function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 26 }, (_, i) => {
    const angle = (i / 26) * Math.PI * 2 + Math.random() * 0.4
    const dist = 60 + Math.random() * 70
    return {
      x: `${Math.cos(angle) * dist}px`, y: `${Math.sin(angle) * dist - 20}px`, r: `${Math.round(Math.random() * 540 - 270)}deg`,
      bg: ['#087F73', '#F2B33D', '#A8DCCF', '#FFF7E6'][i % 4], delay: `${Math.random() * 80}ms`,
    }
  }), [])
  if (reducedMotion()) return null
  return (
    <span className="confetti" aria-hidden>
      {pieces.map((p, i) => <i key={i} style={{ '--x': p.x, '--y': p.y, '--r': p.r, background: p.bg, animationDelay: p.delay }} />)}
    </span>
  )
}
