// =============================================================================
// PublicFooter.jsx — the footer of the public pages: grouped links, the one
// contact address and the medical note. (The app's own pages keep SiteFooter.)
// =============================================================================

import { Link, useLocation } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { BUSINESS } from '../../legal/business'
import { APP_LANGS, useLang } from '../../i18n/AppLanguage'
import { homePath, hreflang, langOfPath } from '../../seo/paths'

export default function PublicFooter() {
  const { t, setLang } = useLang()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const home = langOfPath(pathname) ? pathname : '/' // stay on this language's own address
  const p = t.pub
  const legal = [['/privacy', t.linkPrivacy], ['/terms', t.linkTerms], ['/pricing', t.linkPricing], ['/cookies', t.linkCookies], ['/accessibility', t.linkAccessibility]]
  // Logged in, "/" is the app itself, so links into the home page's sections would lead nowhere
  const groups = user ? [[p.footSupport, legal]] : [
    [p.footProduct, [[`${home}#how`, p.how], ['/try', p.demo], ['/for-physiotherapists', p.preview], ['/waitlist', t.wl.admin], [`${home}#pricing`, p.pricing]]],
    [p.footCompany, [[`${home}#about`, p.about], [`${home}#pilot`, p.pilot]]],
    [p.footSupport, [[`${home}#faq`, p.faq], ...legal]],
  ]
  return (
    <footer className="mt-auto bg-ink text-white">
      <div className="site-wrap grid grid-cols-2 gap-x-6 gap-y-8 pb-8 pt-12 sm:gap-10 lg:grid-cols-[1.5fr_1fr_1fr_1.3fr]">
        <div className="max-w-xs max-lg:col-span-full">
          <p className="text-lg font-semibold tracking-tight" dir="ltr">RehabVision</p>
          <p className="mt-2 text-sm text-white/75">{p.tagline}</p>
          <p className="mt-5 text-sm text-white/75">{t.contact}<br />
            <a href={`mailto:${BUSINESS.email}`} dir="ltr" className="site-foot-link break-all text-white">{BUSINESS.email}</a>
          </p>
        </div>
        {groups.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2 className="text-sm font-semibold text-white">{title}</h2>
            <ul className="mt-2">
              {links.map(([to, label]) => <li key={to}><Link to={to} className="site-foot-link">{label}</Link></li>)}
            </ul>
          </nav>
        ))}
        {/* Real links to each language's own address, so crawlers find them */}
        {!user && home === pathname && (
          <nav aria-label={t.language} className="col-span-full flex flex-wrap gap-x-5">
            {APP_LANGS.map((l) => (
              <Link key={l.code} to={homePath(l.code)} replace hrefLang={hreflang(l.code)} lang={hreflang(l.code)} className="site-foot-link" onClick={() => setLang(l.code)}>{l.label}</Link>
            ))}
          </nav>
        )}
        <p className="border-t border-white/15 pt-6 text-sm text-white/75 col-span-full">{BUSINESS.name} · {t.country}. {t.footerNote}</p>
      </div>
    </footer>
  )
}
