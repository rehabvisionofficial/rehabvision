// =============================================================================
// HelpPanel.jsx — "Help" for patients and physios: the 24/7 AI assistant
// (SupportChat.jsx). onTeam(question) opens the Feedback form with the question
// filled in; it is the way to get help when the assistant is switched off.
// Server: backend/src/routes/support.js.
// =============================================================================

import { useEffect, useState } from 'react'
import { UsersRound } from 'lucide-react'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'
import SupportChat from './SupportChat'

export default function HelpPanel({ onTeam }) {
  const { t } = useLang()
  const [enabled, setEnabled] = useState(null) // null = still asking the server
  useEffect(() => {
    let on = true
    api('/support/status').then((d) => { if (on) setEnabled(!!d.enabled) }).catch(() => { if (on) setEnabled(false) })
    return () => { on = false }
  }, [])

  return (
    <section className="panel flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-semibold">{t.helpTitle}</h2>
        <p className="text-sm text-muted">{t.helpIntro}</p>
      </div>
      {enabled === null && <div className="skeleton h-64" aria-busy="true" aria-label={t.loading} />}
      {enabled && <SupportChat onHandoff={onTeam} />}
      {enabled === false && (
        <div className="notice flex-wrap items-center bg-amber-tint text-amber-ink">
          <span className="flex-1">{t.err.aiUnavailable}</span>
          <button type="button" className="btn-dark" onClick={() => onTeam('')}><UsersRound aria-hidden /> {t.aiHandoffBtn}</button>
        </div>
      )}
    </section>
  )
}
