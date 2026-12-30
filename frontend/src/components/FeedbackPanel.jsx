// =============================================================================
// FeedbackPanel.jsx — "Feedback" for patients and physios: report an issue, give
// feedback, suggest an improvement or ask for help. Messages go to the admin
// page's Feedback tab and are emailed to the team; the team's replies show here.
// question: passed on from the assistant (HelpPanel.jsx), already filled in.
// Server: backend/src/routes/feedback.js.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Bot, Bug, CircleCheck, HelpCircle, Lightbulb, LoaderCircle, MessageSquareHeart, MessagesSquare, Send } from 'lucide-react'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'

export const KINDS = [['issue', Bug], ['feedback', MessageSquareHeart], ['idea', Lightbulb], ['help', HelpCircle]]

export default function FeedbackPanel({ question, onReplied }) { // onReplied(true) when the team has answered something
  const { t, tr, locale } = useLang()
  const [kind, setKind] = useState(question == null ? 'feedback' : 'help')
  const [message, setMessage] = useState(question?.slice(0, 2000) ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(null)
  const [formKey, setFormKey] = useState(0) // new form after sending: no red 'empty' state
  const [justSent, setJustSent] = useState(false)
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))
  const [fromAssistant, setFromAssistant] = useState(!!question)
  const messageRef = useRef(null)

  // Opened from the assistant: go straight to the message
  useEffect(() => {
    const el = messageRef.current
    if (question == null || !el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
    el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [question])

  const load = () => api('/feedback/mine').then((d) => { setSent(d.feedback); onReplied?.(d.feedback.some((f) => f.reply)) }).catch(() => setSent([]))
  useEffect(() => { load() }, [])

  const send = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api('/feedback', { method: 'POST', body: { kind, message, fromAssistant } })
      setMessage('')
      setFromAssistant(false)
      setFormKey((k) => k + 1)
      setJustSent(true)
      setTimeout(() => setJustSent(false), 4000)
      toast.success(t.fbSent)
      load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-semibold">{t.fbTitle}</h2>
        <p className="text-sm text-muted">{t.fbIntro}</p>
      </div>
      <p className="flex items-center gap-2 rounded-2xl bg-accent-tint px-3 py-2 text-sm font-medium text-accent-hover"><MessagesSquare aria-hidden className="h-4 w-4 shrink-0" /> {t.fbWhereReplies}</p>
      {fromAssistant && message && <p role="status" className="notice bg-amber-tint text-sm text-amber-ink"><Bot aria-hidden /> {t.aiFromChat}</p>}
      {justSent && <p role="status" className="fb-sent flex items-center gap-2 rounded-2xl bg-accent px-4 py-3 font-semibold text-white"><CircleCheck aria-hidden /> {t.fbSent}</p>}
      <form key={formKey} onSubmit={send} className="flex flex-col gap-3">
        <div role="radiogroup" aria-label={t.fbKindLabel} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {KINDS.map(([k, Icon]) => (
            <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-3 py-2.5 text-sm font-semibold transition ${kind === k ? 'border-accent bg-accent-tint text-accent-hover' : 'border-transparent bg-paper text-ink hover:bg-accent/10'}`}>
              <input type="radio" className="sr-only" name="fb-kind" checked={kind === k} onChange={() => setKind(k)} />
              <Icon aria-hidden className="h-4 w-4 shrink-0" /> {t.fbKinds[k]}
            </label>
          ))}
        </div>
        <label className="field-label">
          {t.fbMessage}
          <textarea ref={messageRef} className="field min-h-[7rem]" required minLength={5} maxLength={2000} value={message} placeholder={t.fbPh[kind]}
            onChange={(e) => setMessage(e.target.value)} dir="auto" />
          <span className={`text-xs font-normal ${message.trim().length >= 5 ? 'text-accent-hover' : ''}`}>{t.fbMinChars} · {message.length}/2000</span>
        </label>
        {error && <p role="alert" className="alert-error">{tr(error)}</p>}
        <button className="btn-primary self-start" disabled={busy || message.trim().length < 5}>
          {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <Send aria-hidden className="rtl:-scale-x-100" />} {t.fbSend}
        </button>
      </form>

      {sent?.length > 0 && (
        <details className="text-sm" open={sent.some((f) => f.reply) || undefined}>
          <summary className="cursor-pointer font-semibold">{t.fbMine(sent.length)}{sent.some((f) => f.reply) && <span className="pill-ok ms-2 text-xs">{t.fbHasReply}</span>}</summary>
          <ul className="mt-3 flex flex-col gap-2">
            {sent.map((f) => (
              <li key={f._id} className="flex flex-col gap-1.5 rounded-2xl bg-paper p-3">
                <span className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="chip">{t.fbKinds[f.kind]}</span>
                  <span className={f.status === 'done' ? 'pill-ok' : 'pill-quiet'}>{t.fbStatus[f.status]}</span>
                  <span className="text-muted">{date(f.createdAt)}</span>
                </span>
                <p className="whitespace-pre-line" dir="auto">{f.message}</p>
                {f.reply && (
                  <div className="flex flex-col gap-1 rounded-xl border-s-4 border-accent bg-accent-tint px-3 py-2.5">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-accent-hover"><MessagesSquare aria-hidden className="h-3.5 w-3.5" /> {t.fbReply}</span>
                    <p className="whitespace-pre-line text-ink" dir="auto">{f.reply}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
