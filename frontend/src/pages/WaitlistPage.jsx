// =============================================================================
// WaitlistPage.jsx — /waitlist: the page to share with patients who have no
// physiotherapist on RehabVision yet. Joining is a normal patient sign-up with a
// region. Opened from our email with ?leave=<token>, it offers to leave the list
// (a button, because mail scanners open every link by themselves).
// =============================================================================

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api'
import SiteLayout from '../components/site/SiteLayout'
import { useLang } from '../i18n/AppLanguage'

function Leave({ token }) {
  const { t, tr } = useLang()
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const leave = async () => {
    setBusy(true)
    setError('')
    try {
      await api('/auth/leave-waitlist', { method: 'POST', body: { token } })
      setDone(true)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return (
    <main id="content" className="site-wrap py-16 lg:py-24">
      <h1 className="site-h2" aria-live="polite">{done ? t.wl.left : t.wl.leaveTitle}</h1>
      {!done && <p className="site-lead mt-4">{t.wl.leaveText}</p>}
      {error && <p role="alert" className="alert-error mt-6">{tr(error)}</p>}
      {!done && <button className="btn-dark btn-lg mt-8" disabled={busy} onClick={leave}>{t.wl.leave}</button>}
    </main>
  )
}

export default function WaitlistPage() {
  const { t } = useLang()
  const [params] = useSearchParams()
  const w = t.wl
  if (params.has('leave')) return <SiteLayout><Leave token={params.get('leave')} /></SiteLayout>
  const join = <Link to="/register?role=patient&waitlist=1" className="btn-primary btn-lg whitespace-normal">{w.join}</Link>
  return (
    <SiteLayout>
      <main id="content">
        <div className="site-wrap pb-14 pt-10 lg:pb-20 lg:pt-16">
          <h1 className="site-h1 max-w-4xl">{w.title}</h1>
          <p className="site-lead mt-5">{w.text}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {join}
            <Link to="/try" className="btn-secondary btn-lg whitespace-normal">{t.pub.tryDemo}</Link>
          </div>
          <p className="mt-4 text-sm text-muted">{w.free}</p>
        </div>
        <section className="site-section border-t border-ink/10">
          <div className="site-wrap grid items-start gap-12 lg:grid-cols-2 lg:gap-20">
            <div>
              <h2 className="site-h2">{w.howTitle}</h2>
              <ol className="mt-8 flex flex-col gap-5">
                {w.steps.map((x, i) => (
                  <li key={x} className="flex gap-4 border-t border-ink/20 pt-5 text-lg"><span aria-hidden className="w-5 shrink-0 font-semibold tabular-nums text-accent">{i + 1}</span><span>{x}</span></li>
                ))}
              </ol>
            </div>
            <div className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink/10 sm:p-7">
              <h2 className="text-2xl font-semibold">{w.privacyTitle}</h2>
              <p>{w.privacy}</p>
              <p>{w.honest}</p>
              <Link to="/privacy" className="link self-start py-1">{t.linkPrivacy}</Link>
              {join}
            </div>
          </div>
        </section>
      </main>
    </SiteLayout>
  )
}
