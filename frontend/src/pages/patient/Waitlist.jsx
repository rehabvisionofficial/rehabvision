// Waitlist.jsx — for a patient without a physiotherapist: join the waitlist for
// their region, or see that they are on it and leave it.
import { useState } from 'react'
import { toast } from 'react-hot-toast'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { REGIONS } from '../../billing/pricing'
import { useLang } from '../../i18n/AppLanguage'

export default function Waitlist() {
  const { user, setUser, logout } = useAuth()
  const { t, tr } = useLang()
  const w = t.wl
  const [region, setRegion] = useState(user.region ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async (options, message) => {
    setBusy(true)
    setError('')
    try {
      setUser((await api('/patient/waitlist', options)).user)
      toast.success(message)
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) } finally { setBusy(false) }
  }

  return (
    <section className="panel flex flex-col gap-3">
      <h3 className="text-lg font-semibold">{user.waitlist ? w.onTitle : w.cardTitle}</h3>
      <p className="text-muted">{user.waitlist ? w.onText(t.regions[user.region]) : w.cardText}</p>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      {user.waitlist ? (
        <button className="btn-ghost -ms-3 self-start px-3" disabled={busy} onClick={() => save({ method: 'DELETE' }, w.left)}>{w.leave}</button>
      ) : (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); save({ method: 'PUT', body: { region } }, w.onTitle) }}>
          <label className="field-label w-full max-w-xs text-ink sm:w-auto sm:flex-1">{w.region}
            <select className="field" value={region} onChange={(e) => setRegion(e.target.value)} required>
              <option value="">{w.regionPick}</option>
              {Object.keys(REGIONS).map((r) => <option key={r} value={r}>{t.regions[r]}</option>)}
            </select>
          </label>
          <button className="btn-secondary min-h-[3rem]" disabled={busy}>{w.join}</button>
        </form>
      )}
    </section>
  )
}
