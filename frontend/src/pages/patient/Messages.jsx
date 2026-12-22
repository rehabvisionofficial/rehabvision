// Messages.jsx — the patient's messages with their physiotherapist. Opening the
// page marks the physio's messages as seen.
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../../api'
import { useAuth } from '../../auth/authContext'
import { useLang } from '../../i18n/AppLanguage'
import { usePlan } from '../../care/planContext'
import MessageThread from '../../care/MessageThread'

export default function Messages() {
  const { user, logout } = useAuth()
  const { t, tr } = useLang()
  const c = t.care
  const { plan, catalog, reload, milestone } = usePlan()
  const [params] = useSearchParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const d = await api('/patient/messages')
      setData(d)
      setError('')
      const upTo = d.messages.at(-1)?.sentAt // only what is on the screen
      if (upTo) api('/patient/messages/seen', { method: 'PUT', body: { upTo } }).then(() => reload()).catch(() => {})
    } catch (e) { if (e.status === 401) logout(); else setError(e.message) }
  }, [logout, reload])
  useEffect(() => { load() }, [load])

  const send = async (body) => {
    const { message } = await api('/patient/messages', { method: 'POST', body })
    setData((d) => ({ ...d, messages: [...d.messages.filter((m) => m._id !== message._id), message] }))
    milestone('first_question')
  }
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h2 className="section-title mb-0">{user.physio ? c.messagesWith(user.physio.name) : c.messages}</h2>
      <p className="text-sm text-muted">{c.limits}</p>
      {error && <div role="alert" className="alert-error flex-wrap items-center"><span className="me-auto">{c.loadFailed} {tr(error)}</span><button className="btn-secondary" onClick={load}>{c.retry}</button></div>}
      {data === null ? !error && <div className="skeleton h-48" aria-label={t.loading} /> : (
        <MessageThread me="patient" messages={data.messages} other={user.physio?.name ?? ''} canSend={data.canSend} onSend={send}
          draftKey={`draft:${user._id}`} sessions={plan?.sessions ?? []} about={params.get('about')} catalog={catalog} />
      )}
    </section>
  )
}
