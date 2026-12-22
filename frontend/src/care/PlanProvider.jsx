// =============================================================================
// PlanProvider.jsx — the patient's plan, results and unread count, loaded once
// and shared by the patient pages (usePlan()). If a reload fails, the last loaded
// plan stays on screen with a "not up to date" note. It is only kept in memory:
// nothing personal is cached on the device except results waiting to be sent.
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { api, flushPendingSessions, pendingSessions } from '../api'
import { useAuth } from '../auth/authContext'
import { useLang } from '../i18n/AppLanguage'
import { loadCatalog } from '../pose/catalog'
import { recoverDraft } from './draft'
import { PlanContext } from './planContext'

export default function PlanProvider({ children }) {
  const { user, logout } = useAuth()
  const { t } = useLang()
  const [plan, setPlan] = useState(null)
  const [error, setError] = useState('')
  const [catalog, setCatalog] = useState(null)
  const [resources, setResources] = useState({})
  const [waiting, setWaiting] = useState(() => pendingSessions(user._id))
  const text = useRef(t)
  text.current = t

  const reload = useCallback(async ({ timeout } = {}) => {
    try {
      const next = await api('/patient/plan', { timeout })
      setPlan(next)
      setError('')
      return next
    } catch (e) {
      if (e.status === 401) logout()
      else setError(e.message)
      return null
    }
  }, [logout])

  const sendWaiting = useCallback(async () => {
    const n = await flushPendingSessions(user._id)
    setWaiting(pendingSessions(user._id))
    if (n) toast.success(text.current.sentEarlier(n))
    return n
  }, [user._id])

  useEffect(() => {
    const start = async () => {
      await recoverDraft(user._id) // an exercise that was cut off (closed app, empty battery)
      await sendWaiting()
      await reload()
    }
    start()
    const again = () => { sendWaiting().then(() => reload()) }
    const seen = () => { if (!document.hidden) sendWaiting().then(() => reload()) }
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', seen)
    return () => { window.removeEventListener('online', again); document.removeEventListener('visibilitychange', seen) }
  }, [user._id, reload, sendWaiting])

  // Pictures, files and names. Again whenever the plan gets another version: it may
  // bring an exercise this list doesn't have yet.
  const reloadCatalog = useCallback(() => {
    loadCatalog().then(setCatalog).catch(() => {})
    // grouped by exercise (not Object.groupBy: older phones lack it)
    api('/resources/for-me').then((d) => setResources(d.resources.reduce((m, r) => ({ ...m, [r.exerciseId]: [...(m[r.exerciseId] ?? []), r] }), {}))).catch(() => {})
  }, [])
  const version = plan?.current
  useEffect(() => { if (version !== undefined) reloadCatalog() }, [reloadCatalog, version])

  const saveCare = useCallback(async (change) => {
    const { care } = await api('/patient/care', { method: 'PUT', body: change })
    setPlan((p) => p && { ...p, care })
    return care
  }, [])

  // A short acknowledgement the first time only, and none if they are turned off
  const care = plan?.care
  const milestone = useCallback((key) => {
    if (!care || care.milestones?.includes(key)) return
    saveCare({ milestone: key }).catch(() => {})
    if (!care.quiet) toast.success(text.current.care.milestones[key])
  }, [care, saveCare])

  const value = useMemo(() => ({
    plan, error, catalog, resources, waiting, reload, reloadCatalog, sendWaiting, saveCare, milestone,
    refreshWaiting: () => setWaiting(pendingSessions(user._id)), setPlan,
  }), [plan, error, catalog, resources, waiting, reload, reloadCatalog, sendWaiting, saveCare, milestone, user._id])
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>
}
