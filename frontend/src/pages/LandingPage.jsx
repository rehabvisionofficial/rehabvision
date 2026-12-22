// =============================================================================
// LandingPage.jsx — the public website at "/" for visitors who aren't logged in.
// Each section is its own file in components/site; the text is in i18n/site/<lang>.js.
// =============================================================================

import { Link } from 'react-router'
import FaqSection from '../components/site/FaqSection'
import HeroVisual from '../components/site/HeroVisual'
import PatientsSection from '../components/site/PatientsSection'
import { PilotTeaser } from '../components/site/PilotSection'
import PricingSection from '../components/site/PricingSection'
import PrivacySection from '../components/site/PrivacySection'
import SiteLayout from '../components/site/SiteLayout'
import StorySection from '../components/site/StorySection'
import TherapistPreview from '../components/site/TherapistPreview'
import Workflow from '../components/site/Workflow'
import { useSite } from '../i18n/site'

export default function LandingPage() {
  const { hero, trust, final } = useSite()
  return (
    <SiteLayout>
      <main id="content">
        <section className="site-wrap grid items-center gap-x-14 gap-y-10 pb-14 pt-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pb-20 lg:pt-16">
          <div className="min-w-0">
            <p className="font-semibold text-accent-hover">{hero.eyebrow}</p>
            <h1 className="site-h1 mt-3">{hero.title}</h1>
            <p className="site-lead mt-5">{hero.text}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/try" className="btn-primary btn-lg whitespace-normal max-sm:w-full">{hero.cta}</Link>
              <a href="#therapists" className="btn-secondary btn-lg whitespace-normal max-sm:w-full">{hero.ctaPhysio}</a>
            </div>
            <p className="mt-5 max-w-[52ch] text-sm text-muted">{hero.reassure}</p>
          </div>
          <HeroVisual />
        </section>

        <section aria-label={trust.label} className="border-y border-ink/10 bg-white">
          <ul className="site-wrap grid gap-x-8 gap-y-1 py-4 text-sm font-semibold sm:grid-cols-2 lg:flex lg:flex-wrap lg:justify-between">
            {[trust.award, trust.langs, trust.free, trust.device].map((x) => (
              <li key={x} className="flex items-baseline gap-2.5 py-1.5"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-accent" />{x}</li>
            ))}
          </ul>
        </section>

        <Workflow />
        <TherapistPreview />
        <PilotTeaser />
        <PricingSection />
        <PrivacySection />
        <StorySection />
        <PatientsSection />
        <div className="border-t border-ink/10"><FaqSection /></div>

        <section className="border-t border-ink/10 bg-white">
          <div className="site-wrap flex flex-col items-start justify-between gap-6 py-14 lg:flex-row lg:items-center">
            <h2 className="text-3xl font-semibold">{final.title}</h2>
            <div className="flex flex-wrap gap-3">
              <Link to="/try" className="btn-primary btn-lg whitespace-normal">{hero.cta}</Link>
              <Link to="/for-physiotherapists" className="btn-secondary btn-lg whitespace-normal">{hero.ctaInfo}</Link>
            </div>
          </div>
        </section>
      </main>
    </SiteLayout>
  )
}
