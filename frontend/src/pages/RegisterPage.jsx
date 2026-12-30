// =============================================================================
// RegisterPage.jsx — create an account as a patient or a physiotherapist.
// Physiotherapists automatically get a public ID to share with patients.
// Opened without ?role=, it asks first who the account is for, so nobody signs up
// as the wrong kind of user. An invitation link opens it as a patient.
// Both must accept the Terms and Privacy policy; patients also give explicit
// consent to their exercise plans and results (health data) being stored and
// shared with the physiotherapist they link to.
// =============================================================================

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronRight, LoaderCircle } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import PasswordField from '../components/PasswordField'
import AuthLayout from '../components/AuthLayout'
import { INVITE_KEY } from '../components/JoinInvite'
import RepChart from '../components/RepChart'
import { SquatPhoto } from '../components/site/HeroVisual'
import { SAMPLE_PATIENTS } from '../components/site/siteLogic'
import { getStrings } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'
import { REGIONS } from '../billing/pricing'

const ROLES = ['patient', 'physio']
const invited = () => { try { return Boolean(sessionStorage.getItem(INVITE_KEY)) } catch { return false } }

const RegisterPage = () => {
  const { register } = useAuth()
  const { t, tr } = useLang()
  const [params, setParams] = useSearchParams()
  const role = ROLES.find((r) => r === params.get('role')) // undefined: not chosen yet
  // From /waitlist: the same patient account, but the region is needed
  const waitlist = role === 'patient' && params.get('waitlist') === '1'
  const [form, setForm] = useState({ name: '', email: '', password: '', referralId: '', region: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const setRole = (next, replace = false) => setParams((old) => { const p = new URLSearchParams(old); p.set('role', next); return p }, { replace })
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await register({ ...form, role, waitlist }) // App.jsx then sends the user to "/" (or the demo)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  // Policy links open in a new tab, so the half-filled form isn't lost
  const policyLink = (to, label) => (
    <Link className="link" to={to} target="_blank">{label}<span className="sr-only"> {t.opensNewTab}</span></Link>
  )

  return (
    <AuthLayout aside={role && <NextSteps role={role} waitlist={waitlist} />}>
      <main className="auth-card">
        <h1 className="mb-7 text-3xl font-semibold">{!role ? t.titles['/register'] : role === 'physio' ? t.pub.newPhysio : waitlist ? t.wl.join : t.pub.newPatient}</h1>
        {role !== 'physio' && invited() && <p role="note" className="-mt-3 mb-6 rounded-2xl bg-accent-tint px-4 py-3 text-sm text-accent-hover">{t.pub.invited}</p>}
        {!role && (
          <>
            <h2 className="mb-3 font-semibold">{t.pub.whoFor}</h2>
            <div className="flex flex-col gap-3">
              {[['patient', t.patient, t.pub.patientHint], ['physio', t.physio, t.pub.physioHint]].map(([r, label, hint]) => (
                <button key={r} type="button" onClick={() => setRole(r)} className="flex items-center gap-4 rounded-2xl p-5 text-start ring-1 ring-ink/20 transition hover:bg-accent-tint hover:ring-accent">
                  <span className="min-w-0 flex-1"><span className="block text-xl font-semibold">{label}</span><span className="mt-1 block text-sm text-muted">{hint}</span></span>
                  <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-accent rtl:-scale-x-100" />
                </button>
              ))}
            </div>
          </>
        )}
        {role && <form onSubmit={submit} onInvalidCapture={(e) => { e.preventDefault(); e.currentTarget.querySelector(':invalid')?.focus() }} className="stagger flex flex-col gap-3.5">
          {/* invalid fields show the styled hints below instead of the browser's popup */}
          <fieldset className="mb-1">
            <legend className="form-label mb-2">{t.iAmA}</legend>
            <div className="segmented">
              <span className="segmented-indicator" aria-hidden />
              <label>
                <input className="sr-only" type="radio" name="role" value="patient" checked={role === 'patient'} onChange={() => setRole('patient', true)} />
                {t.patient}
              </label>
              <label>
                <input className="sr-only" type="radio" name="role" value="physio" checked={role === 'physio'} onChange={() => setRole('physio', true)} />
                {t.physio}
              </label>
            </div>
          </fieldset>

          <label className="form-label" htmlFor="reg-name">{t.fullName}</label>
          <input id="reg-name" className="field" placeholder={t.namePlaceholder} autoComplete="name"
            value={form.name} onChange={update('name')} required maxLength={100} />
          <p className="field-hint hint-empty">{t.hintNameEmpty}</p>

          <label className="form-label" htmlFor="reg-email">{t.email}</label>
          <input id="reg-email" className="field" type="email" placeholder="name@example.com" autoComplete="email"
            value={form.email} onChange={update('email')} required />
          <p className="field-hint hint-empty">{t.hintRegEmailEmpty}</p>
          <p className="field-hint hint-format">{t.hintEmailFormat}</p>

          <label className="form-label" htmlFor="reg-password">{t.passwordRule}</label>
          <PasswordField id="reg-password" placeholder={t.choosePassword}
            autoComplete="new-password" value={form.password} onChange={update('password')}
            required minLength={8} maxLength={72} />
          <p className="field-hint hint-empty">{t.hintRegPasswordEmpty}</p>
          <p className="field-hint hint-format">{t.hintPasswordShort}</p>

          {role === 'physio' && (
            <>
              <label className="form-label" htmlFor="reg-referral">{t.referralId}</label>
              <input id="reg-referral" className="field font-mono uppercase placeholder:normal-case" placeholder="PT-XXXXXX" dir="ltr"
                value={form.referralId} onChange={update('referralId')} pattern="s*[Pp][Tt]-[A-Za-z0-9]{6}s*" aria-describedby="reg-referral-help" />
              <p id="reg-referral-help" className="-mt-1 text-xs text-muted">{t.referralHelp}</p>
            </>
          )}

          {role === 'patient' && (
            <>
              <label className="form-label" htmlFor="reg-region">{waitlist ? t.wl.region : t.regRegion}</label>
              <select id="reg-region" className="field" value={form.region} onChange={update('region')} aria-describedby="reg-region-help" required={waitlist}>
                <option value="">{waitlist ? t.wl.regionPick : t.regRegionSkip}</option>
                {Object.keys(REGIONS).map((r) => <option key={r} value={r}>{t.regions[r]}</option>)}
              </select>
              <p id="reg-region-help" className="-mt-1 text-xs text-muted">{waitlist ? t.wl.regionHelp : t.regRegionHelp}</p>
            </>
          )}

          <label className="consent">
            <input type="checkbox" required />
            <span>{t.agreePrefix} {policyLink('/terms', t.linkTerms)} {t.agreeMiddle} {policyLink('/privacy', t.linkPrivacy)}{t.agreeEnd}</span>
          </label>
          {role === 'patient' && (
            <label className="consent">
              <input type="checkbox" required />
              <span>{t.consentHealth}</span>
            </label>
          )}

          {error && <p role="alert" className="alert-error">{tr(error)}</p>}
          <button className="btn-primary btn-lg mt-2 w-full" disabled={busy}>
            {busy ? <><LoaderCircle aria-hidden className="animate-spin" /> {t.creating}</> : waitlist ? t.wl.join : t.createAccount}
          </button>
        </form>}
        <p className="mt-6 text-center text-sm text-muted">{t.haveAccount} <Link className="link" to={params.get('next') === 'demo' ? '/login?next=demo' : '/login'}>{t.logIn}</Link></p>
      </main>
    </AuthLayout>
  )
}

// What happens after signing up, so the first steps (and the trial) are no surprise
function NextSteps({ role, waitlist }) {
  const { t, lang } = useLang()
  const physio = role === 'physio'
  const maya = SAMPLE_PATIENTS[0]
  const { peaks, reps, plan } = maya.sessions[0]
  return (
    <aside className="w-full max-w-md justify-self-center overflow-hidden rounded-3xl bg-ink text-white lg:max-w-none">
      {physio ? (
        <div className="hidden p-8 pb-0 lg:block">
          <div className="rounded-2xl bg-white p-5 text-ink">
            <p className="flex items-baseline justify-between gap-4"><span className="text-lg font-semibold"><bdi>{maya.name}</bdi></span><span className="text-sm text-muted">{t.pub.sample}</span></p>
            <p className="mb-4 text-sm text-muted">{getStrings(lang).exercises[maya.plan.exerciseId]}</p>
            <RepChart peaks={peaks} reps={reps} plan={plan} />
          </div>
        </div>
      ) : <SquatPhoto eager className="hidden aspect-[1146/720] lg:block" />}
      <div className="p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-white">{t.pub.nextTitle}</h2>
        <ol className="mt-4 flex flex-col gap-3">
          {(physio ? t.pub.nextPhysio : waitlist ? t.wl.steps : t.pub.nextPatient).map((x, i) => (
            <li key={x} className="flex gap-3 text-sm"><span aria-hidden className="w-4 shrink-0 font-semibold tabular-nums text-amber">{i + 1}</span><span className="text-white/90">{x}</span></li>
          ))}
        </ol>
        {physio && <p className="mt-5 border-t border-white/20 pt-5 text-sm text-white/90">{t.pub.trial}</p>}
      </div>
    </aside>
  )
}

export default RegisterPage
