// =============================================================================
// InviteForm.jsx — connect to a physio with the invitation they gave: type the
// code (or open their link), see who sent it, confirm. Nothing connects before that.
// =============================================================================

import { useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import { INVITE_KEY } from '../components/JoinInvite'
import { useLang } from '../i18n/AppLanguage'
import { usePatient } from './context'

const forget = () => { try { sessionStorage.removeItem(INVITE_KEY) } catch { /* ignore */ } }

export default function InviteForm() {
  const { setUser, logout } = useAuth()
  const { t, tr } = useLang()
  const { loadCare } = usePatient()
  const [code, setCode] = useState('')
  const [found, setFound] = useState(null) // physio who sent the invite, not yet linked
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (fn) => {
    setError('')
    setBusy(true)
    try { await fn() } catch (e) { if (e.status === 401) logout(); else setError(e.message) } finally { setBusy(false) }
  }
  const check = (value) => run(async () => { setFound(null); setFound((await api(`/patient/invite/${encodeURIComponent(value.trim())}`)).physio) })
  const link = () => run(async () => {
    const data = await api('/patient/physio', { method: 'PUT', body: { code } })
    forget()
    toast.success(t.nowYourPhysio(data.user.physio.name))
    setUser(data.user)
    loadCare()
  })

  // Opened with an invite link (/join/CODE): fill the code in and check it once
  useEffect(() => {
    let saved = null
    try { saved = sessionStorage.getItem(INVITE_KEY) } catch { /* ignore */ }
    if (saved) { setCode(saved); check(saved) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div data-tour="physio">
      {error && <p role="alert" className="alert-error mb-3">{tr(error)}</p>}
      <label htmlFor="physio-id" className="mb-1 block font-semibold text-ink">{t.invCodeLabel}</label>
      <p className="mb-3 text-sm text-muted">{t.invCodeHelp}</p>
      <form onSubmit={(e) => { e.preventDefault(); check(code) }} onInvalidCapture={(e) => { e.preventDefault(); e.currentTarget.querySelector(':invalid')?.focus() }} className="flex flex-wrap gap-2">
        {/* invalid fields show the styled hints below instead of the browser's popup */}
        <input id="physio-id" className="field min-w-0 max-w-xs flex-1 basis-44 font-mono uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal" autoComplete="off" placeholder="XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} required />
        <p className="field-hint hint-empty order-last basis-full [--gap:0.5rem]">{t.invCodeEmpty}</p>
        <button className="btn-primary btn-lg" disabled={busy}>{busy && !found && <LoaderCircle aria-hidden className="animate-spin" />} {t.findPhysio}</button>
      </form>
      {found && (
        <div role="status" className="mt-4 flex animate-alert-in flex-wrap items-center gap-3 rounded-2xl bg-accent-tint px-4 py-3 text-sm ring-2 ring-accent/40">
          <span className="me-auto text-ink">{t.invJoin} <b>{found.name}</b> <bdi dir="ltr">({found.publicId})</bdi></span>
          <button className="btn-primary" onClick={link} disabled={busy}>{t.yesThatsThem}</button>
          <button className="btn-secondary" onClick={() => { setFound(null); forget() }}>{t.cancel}</button>
        </div>
      )}
    </div>
  )
}
