// =============================================================================
// paths.js — the public pages' addresses. The home page has one address per
// language ("/" is English, "/ar" Arabic, …), so search engines can list each.
// =============================================================================

export const SITE = 'https://www.rehabvision.org'
export const HOME_LANGS = ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr'] // AppLanguage.jsx APP_LANGS

export const homePath = (lang) => (lang === 'en' ? '/' : `/${lang}`)

// "/ar" -> 'ar'; null for every other page ("/" follows the visitor's own language)
export const langOfPath = (path) => {
  const code = path.replace(/^\/|\/$/g, '')
  return code !== 'en' && HOME_LANGS.includes(code) ? code : null
}

// Western Armenian has no 2-letter code of its own; search engines know "hy"
export const hreflang = (code) => (code === 'hyw' ? 'hy' : code)

// The website's other pages: search title and description (English, as below)
export const SITE_PAGES = {
  '/try': ['Try the live demo · RehabVision', 'See how RehabVision estimates movement and counts repetitions, with your own camera or a sample session. No account needed.'],
  '/for-physiotherapists': ['For physiotherapists · RehabVision', 'Set home exercise plans, review results between visits and see who may need you. Explore a sample workspace without an account.'],
  '/waitlist': ['Patient waitlist: find a physiotherapist in Lebanon · RehabVision', 'Looking for a physiotherapist in Lebanon who follows your home exercises? Join the free waitlist for your region and we email you when one is taking new patients.'],
}

// Policy pages: search title and description (English, like the page crawlers see)
export const POLICY_PAGES = {
  '/pricing': ['Pricing, cancellation and refunds · RehabVision', 'RehabVision is free for patients. See the plans for physiotherapists, how to cancel and how refunds work.'],
  '/privacy': ['Privacy policy · RehabVision', 'How RehabVision collects, uses and protects your data. Camera tracking runs on your device.'],
  '/terms': ['Terms of use · RehabVision', 'The terms for using RehabVision as a patient or a physiotherapist.'],
  '/cookies': ['Cookies and storage · RehabVision', 'What RehabVision stores in your browser and why.'],
  '/accessibility': ['Accessibility · RehabVision', 'RehabVision\'s accessibility statement.'],
}
