// =============================================================================
// prerender.jsx — runs only at build time (vite.config.js). It turns the public
// pages into ready HTML, so search engines and AI crawlers that don't run
// JavaScript can read them, and visitors see the page before the app loads.
// In the browser, React then replaces that HTML with the live page.
// =============================================================================

import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router'
import { AuthContext } from '../auth/authContext'
import { APP_LANGS, LanguageProvider } from '../i18n/AppLanguage'
import { uiStrings } from '../i18n/ui'
import { BUSINESS } from '../legal/business'
import * as Legal from '../legal/pages'
import { loadSite } from '../i18n/site'
import ForPhysiosPage from '../pages/ForPhysiosPage'
import LandingPage from '../pages/LandingPage'
import TryPage from '../pages/TryPage'
import WaitlistPage from '../pages/WaitlistPage'
import { llmsTxt, structuredData } from './facts'
import { homePath, hreflang, POLICY_PAGES, SITE, SITE_PAGES } from './paths'

const COMPONENTS = {
  '/try': TryPage, '/for-physiotherapists': ForPhysiosPage, '/waitlist': WaitlistPage,
  '/pricing': Legal.PricingPage, '/privacy': Legal.PrivacyPage, '/terms': Legal.TermsPage,
  '/cookies': Legal.CookiesPage, '/accessibility': Legal.AccessibilityPage,
}

const render = (path, lang, Page) => renderToStaticMarkup(
  <StaticRouter location={path}>
    <LanguageProvider initial={lang}>
      <AuthContext.Provider value={{ user: null, loading: false }}><Page /></AuthContext.Provider>
    </LanguageProvider>
  </StaticRouter>,
)

const homes = () => APP_LANGS.map(({ code, dir }) => {
  const t = uiStrings(code)
  return { path: homePath(code), lang: code, dir, title: t.pub.home, description: t.metaDesc, home: true, body: render(homePath(code), code, LandingPage) }
})

const others = () => Object.entries({ ...SITE_PAGES, ...POLICY_PAGES }).map(([path, [title, description]]) => (
  { path, lang: 'en', dir: 'ltr', title, description, body: render(path, 'en', COMPONENTS[path]) }
))

// Every home page lists all its language versions, itself included
const alternates = [
  ...APP_LANGS.map(({ code }) => [hreflang(code), `${SITE}${homePath(code)}`]),
  ['x-default', `${SITE}/`],
]

export default async function prerender() {
  await Promise.all(APP_LANGS.map((l) => loadSite(l.code))) // the text must be there: this render can't wait for it
  const pages = [...homes(), ...others()]
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${SITE}${p.path}</loc>${p.path in POLICY_PAGES ? `<lastmod>${BUSINESS.lastUpdated}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`
  return { pages, alternates, sitemap, llms: llmsTxt(), jsonLd: JSON.stringify(structuredData()).replace(/</g, '\\u003c') }
}
