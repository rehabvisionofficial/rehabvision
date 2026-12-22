// =============================================================================
// PhysiosPage.jsx — /physios: the patients' "Physiotherapists" page.
// Verified, listed physios only (the server decides). Search by name/clinic,
// filter by region (remembered on this device), language, specialty, minimum
// rating and home visits; sort by best match, rating or experience.
// Featured physios come first, always labelled: those of the chosen region, or
// of every region when "All regions" is chosen.
// Filters live in the URL, so Back from a profile keeps them.
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Award, MapPin, Search, SearchX } from 'lucide-react'
import PhysioCard from '../components/physios/PhysioCard'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import { useLang } from '../i18n/AppLanguage'
import { REGIONS } from '../billing/pricing'

const LANGS = ['ar', 'en', 'fr', 'hy', 'es', 'de', 'it', 'tr'] // languages a physio treats in
const SPECIALTIES = ['orthopaedic', 'sports', 'neurological', 'paediatric', 'geriatric', 'womens_health', 'cardiopulmonary', 'post_surgery', 'chronic_pain', 'home_visits']
const PAGE = 24
const REGION_KEY = 'physiosRegion'

const savedRegion = () => {
  try { const r = localStorage.getItem(REGION_KEY); return r && Object.hasOwn(REGIONS, r) ? r : '' } catch { return '' }
}

export default function PhysiosPage() {
  const { t, tr } = useLang()
  const { logout, user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [typed, setTyped] = useState(params.get('q') ?? '')

  // First visit: start from the region chosen last time on this device
  const region = params.has('region') ? params.get('region') : savedRegion() || (Object.hasOwn(REGIONS, user?.region ?? '') ? user.region : '')
  const filters = useMemo(() => ({
    region,
    lang: params.get('lang') ?? '',
    specialty: params.get('specialty') ?? '',
    minRating: params.get('minRating') ?? '',
    homeVisits: params.get('homeVisits') ?? '',
    sort: params.get('sort') ?? 'best',
    q: params.get('q') ?? '',
  }), [params, region])

  // Always from the latest URL (the delayed search must not undo a filter chosen meanwhile)
  const set = (key, value) => {
    if (key === 'region') {
      try { localStorage.setItem(REGION_KEY, value) } catch { /* storage blocked */ }
    }
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (key === 'region') next.set('region', value) // kept even when empty ("all regions" is a choice too)
      else if (value && !(key === 'sort' && value === 'best')) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: true })
  }

  // Search as you type, a moment after the last key
  const typedRef = useRef(typed)
  typedRef.current = typed
  useEffect(() => {
    const id = setTimeout(() => { if (typedRef.current.trim() !== filters.q) set('q', typedRef.current.trim()) }, 300)
    return () => clearTimeout(id)
  }, [typed]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true
    setList(null)
    setShown(PAGE)
    const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v))
    api(`/directory/physios?${q}`)
      .then((d) => { if (alive) { setList(d.physios); setError('') } })
      .catch((e) => { if (!alive) return; if (e.status === 401) logout(); else { setError(e.message); setList([]) } })
    return () => { alive = false }
  }, [filters, logout])

  const anyFilter = filters.region || filters.lang || filters.specialty || filters.minRating || filters.homeVisits || filters.q
  // The page shown so far, split: featured physios (always first, from the server) and the rest
  const visible = list?.slice(0, shown) ?? []
  const featured = visible.filter((p) => p.featured)
  const others = visible.filter((p) => !p.featured)
  const clear = () => {
    setTyped('')
    try { localStorage.setItem(REGION_KEY, '') } catch { /* ignore */ }
    setParams({ region: '' }, { replace: true })
  }

  const select = (key, label, options, anyLabel) => (
    <label className="field-label">
      {label}
      <select className="field-sm" value={filters[key]} onChange={(e) => set(key, e.target.value)}>
        <option value="">{anyLabel}</option>
        {options}
      </select>
    </label>
  )

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h2 className="section-title mb-0">{t.physiosTitle}</h2>
        <p className="max-w-2xl text-muted">{t.physiosIntro}</p>
      </header>

      <section aria-label={t.dirFilters} className="panel flex flex-col gap-4">
        <label className="relative block">
          <span className="sr-only">{t.searchLabel}</span>
          <Search aria-hidden className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input type="search" className="field ps-12" placeholder={t.searchPlaceholder} value={typed} maxLength={60}
            onChange={(e) => setTyped(e.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {select('region', t.dirRegion, Object.keys(REGIONS).map((r) => <option key={r} value={r}>{t.regions[r]}</option>), t.dirAnyRegion)}
          {select('lang', t.dirLanguage, LANGS.map((l) => <option key={l} value={l}>{t.langNames[l]}</option>), t.dirAnyLanguage)}
          {select('specialty', t.dirSpecialty, SPECIALTIES.map((s) => <option key={s} value={s}>{t.specialtyNames[s]}</option>), t.dirAnySpecialty)}
          {select('minRating', t.dirMinRating, [4, 3].map((n) => <option key={n} value={n}>{t.dirStarsUp(n)}</option>), t.dirAnyRating)}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="consent">
            <input type="checkbox" checked={filters.homeVisits === '1'} onChange={(e) => set('homeVisits', e.target.checked ? '1' : '')} />
            <span>{t.dirHomeVisitsOnly}</span>
          </label>
          <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold text-muted">
            {t.dirSort}
            <select className="field-sm w-auto max-w-full" value={filters.sort} onChange={(e) => set('sort', e.target.value)}>
              <option value="best">{t.sortBest}</option>
              <option value="rating">{t.sortRating}</option>
              <option value="experience">{t.sortExperience}</option>
            </select>
          </label>
        </div>
      </section>

      {!filters.region && <p className="notice bg-accent-tint text-sm text-accent-hover"><MapPin aria-hidden /> {t.dirPickRegion}</p>}
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      <section aria-busy={list === null} aria-live="polite" className="flex flex-col gap-4">
        {list === null ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={t.loading}>
            {Array.from({ length: 6 }, (_, i) => <li key={i} className="skeleton h-48" />)}
          </ul>
        ) : list.length === 0 ? (
          <div className="card flex flex-col items-center gap-3 border-dashed px-6 py-10 text-center">
            <SearchX aria-hidden className="h-10 w-10 text-muted" />
            <p className="text-lg font-semibold">{t.dirNone}</p>
            <p className="max-w-md text-sm text-muted">{t.dirNoneHint}</p>
            {anyFilter && <button className="btn-secondary" onClick={clear}>{t.dirClearFilters}</button>}
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold text-muted">{t.dirResults(list.length)}</p>
            {featured.length > 0 && (
              // Featured physios get their own gold area, so they can't be mixed up with the rest
              <section aria-labelledby="featured-title" className="featured-zone">
                <h3 id="featured-title" className="featured-zone-title">
                  <span className="featured-banner-icon" aria-hidden><Award /></span>
                  {filters.region ? t.featuredIn(t.regions[filters.region]) : t.featuredBadge}
                </h3>
                <ul className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {featured.map((p) => <li key={p.publicId}><PhysioCard p={p} /></li>)}
                </ul>
              </section>
            )}
            {others.length > 0 && (
              <>
                {featured.length > 0 && <h3 className="text-lg font-semibold text-ink">{t.dirOthers}</h3>}
                <ul className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {others.map((p) => <li key={p.publicId}><PhysioCard p={p} /></li>)}
                </ul>
              </>
            )}
            {shown < list.length && (
              <button className="btn-secondary self-center" onClick={() => setShown((n) => n + PAGE)}>{t.dirShowMore}</button>
            )}
          </>
        )}
      </section>
    </div>
  )
}
