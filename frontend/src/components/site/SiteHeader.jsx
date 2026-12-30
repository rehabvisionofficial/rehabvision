// =============================================================================
// SiteHeader.jsx — the public website's top bar: logo, five links, language,
// log in and "Try live demo". The links fold into a menu as soon as they no
// longer fit, measured rather than guessed, because their length changes a lot
// between languages (French, German and Armenian are much longer than English).
// Logged-in people (on a policy page, say) see a way back to the app instead.
// =============================================================================

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { House, Menu, X } from 'lucide-react'
import { useAuth } from '../../auth/authContext'
import { LanguagePicker, useLang } from '../../i18n/AppLanguage'
import { langOfPath } from '../../seo/paths'

export default function SiteHeader() {
  const { t, lang } = useLang()
  const { user } = useAuth()
  const { pathname, hash } = useLocation()
  const [fits, setFits] = useState(null) // null: not measured yet, as in the ready-made HTML; CSS then guesses by width
  const [open, setOpen] = useState(false)
  const bar = useRef(null)
  const ruler = useRef(null) // an invisible copy of the links, always at full width
  const button = useRef(null)
  const panel = useRef(null)

  const home = langOfPath(pathname) ? pathname : '/' // stay on this language's own address
  const links = [
    [`${home}#how`, t.pub.how],
    [`${home}#patients`, t.pub.patients], // enter an invitation code, or share the link with a physio
    ['/for-physiotherapists', t.pub.physios],
    [`${home}#pricing`, t.pub.pricing],
    [`${home}#about`, t.pub.about],
  ]

  useLayoutEffect(() => {
    if (user) return
    const check = () => {
      const width = (sel) => bar.current.querySelector(sel)?.offsetWidth ?? 0
      setFits(width('[data-logo]') + ruler.current.offsetWidth + width('[data-actions]') + 48 + parseFloat(getComputedStyle(bar.current).paddingLeft) * 2 <= bar.current.clientWidth)
    }
    check()
    const watch = new ResizeObserver(check)
    watch.observe(bar.current)
    watch.observe(ruler.current) // fonts loading, language changing
    return () => watch.disconnect()
  }, [lang, user])

  const guess = fits === null
  const showMenu = !user && !fits
  useEffect(() => { setOpen(false) }, [pathname, hash, fits])

  useEffect(() => {
    if (!open) return
    panel.current.querySelector('a').focus()
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    const onOutside = (e) => { if (!panel.current?.contains(e.target) && !button.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('focusin', onOutside)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onOutside)
      document.removeEventListener('focusin', onOutside)
    }
  }, [open])

  return (
    <header className="site-header">
      <div ref={bar} className="site-wrap relative flex min-h-[4rem] items-center justify-between gap-3 max-[359px]:gap-1">
        <Link to="/" data-logo className="flex shrink-0 items-center gap-2 text-lg font-semibold tracking-tight max-[359px]:gap-1 max-[359px]:text-base" dir="ltr">
          <img src="/site/logo-112.webp" alt="" width="40" height="40" className="h-10 w-10 max-[359px]:h-8 max-[359px]:w-8" /> RehabVision
        </Link>

        {!user && (
          <div aria-hidden className="invisible absolute h-0 overflow-hidden">
            <div ref={ruler} className="flex w-max">
              {links.map(([to, label]) => <span key={to} className="site-nav-link">{label}</span>)}
              <span className="site-nav-link">{t.logIn}</span>
            </div>
          </div>
        )}

        {!user && (fits || guess) && (
          <nav aria-label={t.pub.mainNav} className={guess ? 'hidden xl:flex' : 'flex'}>
            {links.map(([to, label]) => (
              <Link key={to} to={to} className="site-nav-link" aria-current={to === pathname ? 'page' : undefined}>{label}</Link>
            ))}
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-1">
          {!user && (fits || guess) && <Link to="/login" className={`site-nav-link ${guess ? 'max-xl:hidden' : ''}`}>{t.logIn}</Link>}
          <div data-actions className="flex shrink-0 items-center gap-2">
            <LanguagePicker />
            {user
              ? <Link to="/" className="btn-secondary max-[479px]:px-3"><House aria-hidden className="min-[480px]:hidden" /><span className="max-[479px]:sr-only">{t.backToApp}</span></Link>
              : <Link to="/try" className="btn-primary max-[479px]:hidden">{t.pub.tryDemo}</Link>}
          </div>
          {showMenu && (
            <button ref={button} type="button" className={`grid h-11 w-11 place-items-center rounded-xl text-ink hover:bg-paper ${guess ? 'xl:hidden' : ''}`}
              aria-expanded={open} aria-controls="site-menu" aria-label={open ? t.pub.closeMenu : t.pub.menu} onClick={() => setOpen(!open)}>
              {open ? <X aria-hidden /> : <Menu aria-hidden />}
            </button>
          )}
        </div>
      </div>

      {showMenu && open && (
        <nav ref={panel} id="site-menu" aria-label={t.pub.mainNav} className="site-menu">
          <div className="site-wrap flex flex-col py-3">
            {[...links, ['/login', t.logIn]].map(([to, label]) => (
              <Link key={to} to={to} onClick={() => setOpen(false)} aria-current={to === pathname ? 'page' : undefined}
                className="border-b border-rule py-3.5 text-lg font-semibold text-ink last-of-type:border-0">{label}</Link>
            ))}
            <Link to="/try" className="btn-primary btn-lg mt-3 whitespace-normal">{t.pub.tryDemo}</Link>
          </div>
        </nav>
      )}
    </header>
  )
}
