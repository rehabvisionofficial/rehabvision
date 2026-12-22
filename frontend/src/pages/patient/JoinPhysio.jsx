// =============================================================================
// JoinPhysio.jsx — connect with a physiotherapist: enter the invitation code (or
// arrive with an invitation link), see who sent it, then confirm.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { LoaderCircle } from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { usePlan } from '../../care/planContext'
import { INVITE_KEY } from '../../components/JoinInvite'

const forget = () => { try { sessionStorage.removeItem(INVITE_KEY) } catch { /* ignore */ } }

export default function JoinPhysio() {
  const { setUser, logout } = useAuth()
  const { t, tr } = useLang()
  const { reload } = usePlan()
  const [code, setCode] = useState('')
  const [found, setFound] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = useCallback(async (work) => {
    setError('')
    setBusy(true)
    try { await work() } catch (e) { if (e.status === 401) logout(); else setError(e.message) } finally { setBusy(false) }
  }, [logout])
  const check = useCallback((value) => run(async () => {
    setFound(null)
    setFound((await api(`/patient/invite/${encodeURIComponent(value.trim())}`)).physio)
  }), [run])

  // Opened with an invitation link (/join/CODE): fill the code in and check it once
  useEffect(() => {
    let saved = null
    try { saved = sessionStorage.getItem(INVITE_KEY) } catch { /* ignore */ }
    if (!saved) return
    setCode(saved)
    check(saved)
  }, [check])

  const link = () => run(async () => {
    const data = await api('/patient/physio', { method: 'PUT', body: { code } })
    forget()
    setUser(data.user)
    toast.success(t.nowYourPhysio(data.user.physio.name))
    await reload()
  })

  return (
    <div className="mt-2 flex flex-col gap-3">
      <form onSubmit={(e) => { e.preventDefault(); check(code) }} onInvalidCapture={(e) => { e.preventDefault(); e.currentTarget.querySelector(':invalid')?.focus() }} className="flex flex-wrap items-end gap-2">
        <label className="field-label w-full max-w-xs text-ink sm:w-auto sm:flex-1">{t.invCodeLabel}
          <input id="physio-id" className="field font-mono uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal" placeholder="XXXX-XXXX" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} required />
        </label>
        <button className={found ? 'btn-secondary min-h-[3rem]' : 'btn-primary min-h-[3rem]'} disabled={busy}>{busy && !found && <LoaderCircle aria-hidden className="animate-spin" />} {t.care.today.unlinkedGo}</button>
      </form>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      {found && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl bg-white px-4 py-3 ring-2 ring-accent/40">
          <span className="me-auto text-ink">{t.invJoin} <b>{found.name}</b> <bdi dir="ltr">({found.publicId})</bdi></span>
          <button className="btn-primary" onClick={link} disabled={busy}>{t.yesThatsThem}</button>
          <button className="btn-secondary" onClick={() => { setFound(null); forget() }}>{t.cancel}</button>
        </div>
      )}
    </div>
  )
}
