// =============================================================================
// PatientProvider.jsx — one copy of the patient's plan, week, messages and
// settings for all their pages, and the results still waiting on this device.
// If the details can't be loaded, the plan from the login still shows, as
// "assigned exercises": nothing is guessed about days.
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { useAuth } from '../auth/authContext'
import { api, flushPendingSessions, pendingCount, recoverDraft } from '../api'
import { loadCatalog } from '../pose/catalog'
import { getStrings } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'
import { exerciseName } from '../program/format'
import { todayView, weekView } from '../program/schedule'
import { PatientContext } from './context'

const DEFAULTS = { goal: '', guide: 'encouraging', hideProgress: false, hideCelebrations: false, seenVersion: 0, milestones: {}, reminders: null }

function fallbackCare(user) {
  const ctx = { versions: [{ version: 0, effectiveFrom: '1970-01-01', schedule: { mode: 'none' }, exercises: user.exercises ?? [] }], sessions: [], now: new Date() }
  return { today: todayView(ctx), week: weekView(ctx), next: null, program: null, exercises: user.exercises ?? [], versions: [], messages: [], unread: 0, lastActivity: null }
}

export default function PatientProvider({ children }) {
  const { user, refresh, logout } = useAuth()
  const { t, lang } = useLang()
  const [care, setCare] = useState(null)
  const [careError, setCareError] = useState('')
  const [settings, setSettings] = useState(null) // { preferences, push }
  const [catalog, setCatalog] = useState(null)
  const [resources, setResources] = useState({})
  const [pending, setPending] = useState(() => pendingCount(user._id))
  const tRef = useRef(t)
  tRef.current = t

  const loadCare = useCallback(async () => {
    try {
      const data = await api('/patient/care')
      setCare(data)
      setCareError('')
      return data
    } catch (e) {
      if (e.status === 401) logout()
      else setCareError(e.message)
      return null
    }
  }, [logout])

  const flush = useCallback(async () => {
    const n = await flushPendingSessions(user._id)
    setPending(pendingCount(user._id))
    if (n) toast.success(tRef.current.sentEarlier(n))
    return n
  }, [user._id])

  // On opening, on coming back to the tab, and when the internet returns
  useEffect(() => {
    recoverDraft(user._id)
    const sync = () => flush().then(loadCare)
    sync()
    refresh().catch((e) => { if (e.status === 401) logout() })
    api('/me/preferences').then(setSettings).catch(() => {})
    // grouped by exercise (not Object.groupBy: older phones lack it)
    api('/resources/for-me').then((d) => setResources(d.resources.reduce((m, r) => ({ ...m, [r.exerciseId]: [...(m[r.exerciseId] ?? []), r] }), {}))).catch(() => {})
    loadCatalog().then(setCatalog).catch(() => {}) // built-in + my physio's own exercises in my plan
    const onShow = () => { if (!document.hidden) sync() }
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', onShow)
    return () => { window.removeEventListener('online', sync); document.removeEventListener('visibilitychange', onShow) }
  }, [user._id, refresh, logout, flush, loadCare])

  const savePrefs = useCallback(async (patch) => {
    const data = await api('/me/preferences', { method: 'PUT', body: patch })
    setSettings(data)
    // each of these is said once in a lifetime, and never about pain, range or repeats
    if (data.milestone && !data.preferences.hideCelebrations) toast.success(tRef.current.care.milestone[data.milestone])
    return data
  }, [])
  const milestone = useCallback((name) => savePrefs({ milestone: name }).catch(() => {}), [savePrefs])

  const value = useMemo(() => {
    const names = getStrings(lang).exercises
    return {
      care: care ?? fallbackCare(user), known: Boolean(care), careError, loadCare, flush, pending, setPending: () => setPending(pendingCount(user._id)),
      prefs: { ...DEFAULTS, ...settings?.preferences }, push: settings?.push ?? null, settings, setSettings, savePrefs, milestone,
      catalog, resources, nameOf: (x) => exerciseName(x, { names, catalog, t }),
    }
  }, [care, careError, loadCare, flush, pending, settings, savePrefs, milestone, catalog, resources, lang, t, user])

  return <PatientContext.Provider value={value}>{children}</PatientContext.Provider>
}
