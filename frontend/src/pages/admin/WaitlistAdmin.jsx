// =============================================================================
// WaitlistAdmin.jsx — the "Waitlist" tab of the admin page: how many patients
// wait in each region and how many physios there have room, and a button to email
// them. Names stay folded away, so the numbers can be shown to a physiotherapist.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Hourglass, LoaderCircle, Mail } from 'lucide-react'
import useConfirm from '../../components/useConfirm'
import { api } from '../../api'
import { useLang } from '../../i18n/AppLanguage'

export default function WaitlistAdmin() {
  const { t, tr, locale } = useLang()
  const w = t.wl
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [confirm, confirmDialog] = useConfirm()
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))

  const load = useCallback(async () => setData(await api('/admin/waitlist')), [])
  useEffect(() => { load().catch((e) => setError(e.message)) }, [load])

  const send = async ({ region, toEmail }) => {
    if (!(await confirm({ title: w.emailTitle(t.regions[region]), message: w.emailText(toEmail), confirmLabel: w.email(toEmail) }))) return
    setError('')
    setBusy(region)
    try {
      const { sent, left } = await api('/admin/waitlist/notify', { method: 'POST', body: { region } })
      toast.success(w.sent(sent, left))
      await load()
    } catch (e) { setError(e.message) } finally { setBusy('') }
  }

  const regions = data && [...data.regions].sort((a, b) => b.waiting - a.waiting)
  return (
    <section className="flex flex-col gap-5">
      <h2 className="section-title mb-0"><Hourglass aria-hidden className="h-6 w-6 text-amber-ink" /> {w.admin}</h2>
      <p className="max-w-3xl text-sm text-muted">{w.adminIntro}</p>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      {!data ? (!error && <div className="skeleton h-40" aria-busy="true" aria-label={t.loading} />) : (
        <>
          <div>
            <p className="text-5xl font-semibold tabular-nums">{data.people.length}</p>
            <p className="font-semibold">{w.total}</p>
            {data.unconfirmed > 0 && <p className="mt-1 text-sm text-muted">{w.adminUnconfirmed(data.unconfirmed)}</p>}
          </div>
          <div className="panel overflow-x-auto">
            <table className="w-full text-start">
              <thead className="text-sm text-muted">
                <tr>{[w.colRegion, w.colWaiting, w.colPhysios].map((x) => <th key={x} scope="col" className="pb-2 pe-4 text-start font-semibold">{x}</th>)}<td /></tr>
              </thead>
              <tbody>
                {regions.map((r) => (
                  <tr key={r.region} className="border-t border-rule">
                    <th scope="row" className="py-2.5 pe-4 text-start font-semibold">{t.regions[r.region]}</th>
                    <td className="py-2.5 pe-4 text-lg font-semibold tabular-nums">{r.waiting}</td>
                    <td className="py-2.5 pe-4 tabular-nums">{r.physios}</td>
                    <td className="py-2.5 text-end">
                      {r.toEmail > 0 && r.physios > 0 && (
                        <button type="button" className="btn-secondary" disabled={!!busy} onClick={() => send(r)}>
                          {busy === r.region ? <LoaderCircle aria-hidden className="animate-spin" /> : <Mail aria-hidden />} {w.email(r.toEmail)}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.people.length > 0 && (
            <details className="panel">
              <summary className="cursor-pointer font-semibold">{w.people}</summary>
              <ul className="mt-3 flex flex-col">
                {data.people.map((p) => (
                  <li key={p._id} className="border-t border-rule py-2 text-sm">
                    <bdi className="font-semibold">{p.name}</bdi> · <bdi dir="ltr">{p.email}</bdi>
                    <span className="block text-muted">{t.regions[p.region]} · {date(p.joinedAt)}{p.notifiedAt && <> · {w.notified(date(p.notifiedAt))}</>}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {confirmDialog}
    </section>
  )
}
