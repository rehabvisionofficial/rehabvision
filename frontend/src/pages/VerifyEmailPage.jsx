// =============================================================================
// VerifyEmailPage.jsx — opened from the link in the sign-up email
// (/verify-email?token=...). Confirms the email straight away; works whether
// or not this browser is logged in (the email may be opened on another device).
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CircleCheck, LoaderCircle, MailX } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import AuthLayout from '../components/AuthLayout'
import { useLang } from '../i18n/AppLanguage'

const VerifyEmailPage = () => {
  const { user, refresh } = useAuth()
  const { t, tr } = useLang()
  const [params] = useSearchParams()
  const [state, setState] = useState('busy') // busy | done | error
  const [error, setError] = useState('')
  const sent = useRef(false) // the token works once: don't send it twice (React dev mode runs effects twice)

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    api('/auth/verify-email', { method: 'POST', body: { token: params.get('token') || '' } })
      .then(() => { setState('done'); if (user) refresh().catch(() => {}) })
      .catch((e) => { setError(e.message); setState('error') })
  }, [params, user, refresh])

  return (
    <AuthLayout>
      <main className="auth-card flex flex-col items-center gap-4 text-center" aria-live="polite">
        {state === 'busy' && <><LoaderCircle aria-hidden className="h-10 w-10 animate-spin text-accent" /><h1 className="text-2xl font-semibold">{t.verifyingEmail}</h1></>}
        {state === 'done' && <><CircleCheck aria-hidden className="h-12 w-12 text-accent" /><h1 className="text-2xl font-semibold">{t.emailConfirmed}</h1></>}
        {state === 'error' && <><MailX aria-hidden className="h-12 w-12 text-danger" /><div role="alert"><h1 className="text-2xl font-semibold">{tr(error)}</h1></div></>}
        {state !== 'busy' && <Link className="btn-primary btn-lg mt-2" to={user ? '/' : '/login'}>{t.continueToApp}</Link>}
      </main>
    </AuthLayout>
  )
}

export default VerifyEmailPage
