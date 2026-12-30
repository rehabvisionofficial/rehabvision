// =============================================================================
// publicPages.jsx — the public website's pages, each downloaded only when opened.
// loadPublic() fetches the first one ahead (main.jsx): its text is already on
// screen (seo/prerender.jsx) and must not vanish while the code arrives.
// =============================================================================

import { lazy, useState } from 'react'
import { loadSite } from '../i18n/site'
import { loadLegal } from '../legal/LegalPage'
import { langOfPath, POLICY_PAGES } from '../seo/paths'

function page(load) {
  let ready = null
  const fetchPage = () => load().then((m) => { ready = m.default; return m })
  const Lazy = lazy(fetchPage)
  function PublicPage() {
    const [Page] = useState(() => ready ?? Lazy) // stays the same while open
    return <Page />
  }
  return [PublicPage, fetchPage]
}

export const [LandingPage, loadLanding] = page(() => import('./LandingPage'))
export const [TryPage, loadTry] = page(() => import('./TryPage'))
export const [ForPhysiosPage, loadForPhysios] = page(() => import('./ForPhysiosPage'))
export const [WaitlistPage, loadWaitlist] = page(() => import('./WaitlistPage'))

// "/" and the pages without a language address are ready-made in English only
export function loadPublic(path) {
  if (path in POLICY_PAGES) return loadLegal()
  const load = { '/try': loadTry, '/for-physiotherapists': loadForPhysios, '/waitlist': loadWaitlist }[path] ?? loadLanding
  return Promise.all([load(), loadSite(langOfPath(path) ?? 'en')])
}
