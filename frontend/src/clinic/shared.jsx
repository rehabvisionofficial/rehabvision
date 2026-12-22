// Small pieces the physio's pages share: the address-bar state and the patient's plan state.
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { getStrings } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'
import { exerciseName } from '../program/format'

// Search, filters and the open patient live in the address, so Back, links and
// returning from a patient keep them. set({ key: value | null })
export function useQuery() {
  const [params, setParams] = useSearchParams()
  const set = useCallback((patch, options) => setParams((old) => {
    const next = new URLSearchParams(old)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    return next
  }, options), [setParams])
  return [params, set]
}

export function useNames(catalog) {
  const { t, lang } = useLang()
  return useMemo(() => (x) => exerciseName(x, { names: getStrings(lang).exercises, catalog, t }), [catalog, t, lang])
}

const NOT_RUNNING = ['noPlan', 'paused', 'notStarted', 'ended']
export const planState = (state) => (NOT_RUNNING.includes(state) ? state : 'running')
export function StatePill({ state }) {
  const { t } = useLang()
  const s = planState(state)
  return <span className={`${s === 'running' ? 'pill-ok' : 'pill-quiet'} text-xs`}>{t.clinic.state[s]}</span>
}
