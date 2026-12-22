// =============================================================================
// SupportChat.jsx — the AI support assistant in the Feedback area, for
// patients and physios: a 24/7 chat that answers questions about the app and
// guides step by step. Its answers can carry buttons that open the right tab
// or page, and a "Message the team" button when it can't help (onHandoff
// moves the person's question into the Feedback form, which emails the team).
// The conversation stays in this browser tab (sessionStorage), never on the server.
// Server: backend/src/routes/support.js (knowledge: data/supportKnowledge.js).
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, Bot, LoaderCircle, RotateCcw, SendHorizontal, UsersRound } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import { useLang } from '../i18n/AppLanguage'
import { parseRich } from './richText'

const MAX_CHARS = 1000 // backend/src/routes/support.js
// The message box grows with the text up to 160px, then scrolls
const grow = (el) => {
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden'
}
const storeKey = (id) => `supportChat:${id}`
const load = (id) => {
  try { const v = JSON.parse(sessionStorage.getItem(storeKey(id)) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
const save = (id, list) => {
  try { sessionStorage.setItem(storeKey(id), JSON.stringify(list.slice(-40))) } catch { /* storage blocked */ }
}

// Where each place the assistant may suggest leads (the server allowlists them per role)
const PLACE_PATH = {
  patient: { exercises: '/', progress: '/?view=progress', messages: '/?view=messages', care: '/?view=care', settings: '/?view=settings', physios: '/physios' },
  physio: { patients: '/', review: '/?tab=review', templates: '/?tab=templates', reminders: '/?tab=reminders', custom: '/?tab=custom', profile: '/?tab=profile', verification: '/?tab=verification', billing: '/?tab=billing', aid: '/?tab=aid' },
  common: { pricing: '/pricing', privacy: '/privacy', terms: '/terms', cookies: '/cookies', accessibility: '/accessibility' },
}

// The assistant writes light Markdown: paragraphs, "- " lists, "1. " steps and **bold**.
// Turned into React elements (never HTML), so nothing it writes can run.
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={i} dir="ltr" className="rounded bg-paper px-1.5 font-semibold">{part.slice(1, -1)}</code>
    return part
  })
}
const lines = (list) => list.map((l, j) => <span key={j}>{j > 0 && <br />}{inline(l)}</span>)
const LIST = { ol: 'list-decimal space-y-1.5 ps-5 marker:font-semibold marker:text-accent', ul: 'list-disc space-y-1 ps-5 marker:text-accent' }
function RichText({ text }) {
  return parseRich(text).map((b, i) => {
    if (b.type === 'p') return <p key={i}>{lines(b.lines)}</p>
    const List = b.type
    return (
      <List key={i} className={LIST[b.type]}>
        {b.items.map((item, j) => (
          <li key={j}>
            {lines(item.lines)}
            {item.sub && <item.sub.type className={`mt-1 ${LIST[item.sub.type]}`}>{item.sub.items.map((s, k) => <li key={k}>{inline(s)}</li>)}</item.sub.type>}
          </li>
        ))}
      </List>
    )
  })
}

export default function SupportChat({ onHandoff }) {
  const { t, tr, lang } = useLang()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [messages, setMessages] = useState(() => load(user._id))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [error, setError] = useState('')
  const logRef = useRef(null)
  const inputRef = useRef(null)
  const alive = useRef(true)
  useEffect(() => { // (set again on mount: React's dev mode mounts twice)
    alive.current = true
    return () => { alive.current = false }
  }, [])

  useEffect(() => { save(user._id, messages) }, [messages, user._id])
  // Keep the newest message in view (inside the chat box only, not the page)
  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, busy, slow, error])
  useEffect(() => {
    if (!busy) return setSlow(false)
    const id = setTimeout(() => setSlow(true), 10_000)
    return () => clearTimeout(id)
  }, [busy])

  const firstName = user.name.trim().split(/\s+/)[0]
  const suggestions = user.role === 'physio' ? t.aiSuggestPhysio : t.aiSuggestPatient
  const placeLabel = (p) => ({
    exercises: t.aiOpen(t.care.navToday), progress: t.aiOpen(t.care.navProgress), messages: t.aiOpen(t.care.navMessages), care: t.aiOpen(t.care.navCare), settings: t.aiOpen(t.care.navSettings),
    review: t.aiOpen(t.care.navReview), templates: t.aiOpen(t.care.navTemplates), reminders: t.aiOpen(t.care.reminders), physios: t.aiOpen(t.navPhysios), patients: t.aiOpen(t.tabPatients), custom: t.aiOpen(t.tabCustom),
    profile: t.aiOpen(t.tabProfile), verification: t.aiOpen(t.tabVerification), billing: t.aiOpen(t.tabBilling), aid: t.aiOpen(t.tabAid),
    pricing: t.linkPricing, privacy: t.linkPrivacy, terms: t.linkTerms, cookies: t.linkCookies, accessibility: t.linkAccessibility,
  }[p])
  const pathOf = (p) => PLACE_PATH[user.role]?.[p] ?? PLACE_PATH.common[p]

  const ask = async (list) => {
    setError('')
    setBusy(true)
    try {
      const d = await api('/support/chat', {
        method: 'POST',
        body: { lang, messages: list.map(({ role, content }) => ({ role, content })) },
      })
      if (!alive.current) return
      setMessages([...list, { role: 'assistant', content: d.reply, actions: d.actions ?? [], handoff: !!d.handoff }])
    } catch (e) {
      if (alive.current) setError(e.message)
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  const send = (q) => {
    const content = q.trim()
    if (!content || busy || content.length > MAX_CHARS) return
    const list = [...messages, { role: 'user', content }]
    setMessages(list)
    setText('')
    if (inputRef.current) { inputRef.current.style.height = ''; inputRef.current.style.overflowY = '' }
    ask(list)
  }

  const retry = () => { if (messages.at(-1)?.role === 'user') ask(messages) }
  const restart = () => { setMessages([]); setError(''); inputRef.current?.focus() }

  // The person's questions so far, for the Feedback form
  const handoff = () => {
    const questions = messages.filter((m) => m.role === 'user').slice(-3).map((m) => m.content)
    onHandoff?.(questions.length ? `${t.aiPrefill}\n${questions.map((q) => `“${q}”`).join('\n')}\n\n` : '')
  }

  const open = (p) => {
    navigate(pathOf(p))
    window.scrollTo(0, 0)
  }

  const lastBot = messages.findLastIndex((m) => m.role === 'assistant')

  return (
    <div className="support-chat flex flex-col overflow-hidden rounded-3xl border border-rule bg-white">
      <div className="flex items-center gap-3 border-b border-rule bg-ink px-4 py-3 text-white">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent" aria-hidden><Bot className="h-5 w-5" /></span>
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate font-semibold">{t.aiTitle}</span>
          <span className="flex items-center gap-1.5 text-xs text-white/75"><span className="support-online" aria-hidden /> {t.aiStatus}</span>
        </span>
        {messages.length > 0 && (
          <button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-white/85 transition hover:bg-white/10 hover:text-white" onClick={restart}>
            <RotateCcw aria-hidden className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t.aiNewChat}</span><span className="sr-only sm:hidden">{t.aiNewChat}</span>
          </button>
        )}
      </div>

      <div ref={logRef} role="log" aria-label={t.aiChatLabel} aria-live="polite" aria-busy={busy}
        className="flex max-h-[28rem] min-h-[16rem] flex-col gap-3 overflow-y-auto overscroll-contain bg-paper/60 px-3 py-4 sm:px-4">
        <Bubble who="assistant" label={t.aiBot}><p>{t.aiHello(firstName)}</p></Bubble>

        {messages.length === 0 && (
          <div className="flex flex-col gap-2 ps-11">
            <span className="text-xs font-semibold text-muted">{t.aiSuggestTitle}</span>
            <ul className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <li key={s}>
                  <button type="button" className="support-suggestion" onClick={() => send(s)} disabled={busy}>{s}</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {messages.map((m, i) => (
          <Bubble key={i} who={m.role} label={m.role === 'user' ? t.aiYou : t.aiBot}>
            {m.role === 'user' ? <p className="whitespace-pre-line">{m.content}</p> : <RichText text={m.content} />}
            {m.role === 'assistant' && (m.actions?.length > 0 || (m.handoff && i === lastBot)) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {m.actions?.filter(pathOf).map((p) => (
                  <button key={p} type="button" className="support-action" onClick={() => open(p)}>
                    {placeLabel(p)} <ArrowRight aria-hidden className="h-4 w-4 rtl:-scale-x-100" />
                  </button>
                ))}
              </div>
            )}
            {m.role === 'assistant' && m.handoff && i === lastBot && (
              <div className="mt-3 flex flex-col gap-2 rounded-2xl bg-amber-tint px-3 py-3 text-amber-ink">
                <span className="font-semibold">{t.aiHandoffTitle}</span>
                <span className="text-sm">{t.aiHandoffText}</span>
                <button type="button" className="btn-dark self-start" onClick={handoff}><UsersRound aria-hidden /> {t.aiHandoffBtn}</button>
              </div>
            )}
          </Bubble>
        ))}

        {busy && (
          <Bubble who="assistant" label={t.aiBot}>
            <span className="flex items-center gap-2" role="status">
              <span className="support-typing" aria-hidden><span /><span /><span /></span>
              <span className="sr-only">{t.aiThinking}</span>
            </span>
            {slow && <p className="mt-2 text-xs text-muted">{t.aiSlow}</p>}
          </Bubble>
        )}

        {/* left before the answer came (e.g. went to another tab): ask again */}
        {!busy && !error && messages.at(-1)?.role === 'user' && (
          <button type="button" className="btn-secondary self-start ms-10" onClick={retry}><RotateCcw aria-hidden /> {t.aiRetry}</button>
        )}

        {error && (
          <div role="alert" className="alert-error flex flex-col items-start gap-2">
            <span>{tr(error)}</span>
            <span className="flex flex-wrap gap-2">
              {messages.at(-1)?.role === 'user' && <button type="button" className="btn-secondary" onClick={retry}><RotateCcw aria-hidden /> {t.aiRetry}</button>}
              <button type="button" className="btn-dark" onClick={handoff}><UsersRound aria-hidden /> {t.aiHandoffBtn}</button>
            </span>
          </div>
        )}
      </div>

      <form className="flex flex-col gap-2 border-t border-rule p-3 sm:p-4" onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <div className="flex items-end gap-2">
          <label className="flex-1">
            <span className="sr-only">{t.aiPlaceholder}</span>
            <textarea ref={inputRef} className="field max-h-40 min-h-[3rem] resize-none overflow-hidden py-3 placeholder:truncate" rows={1} maxLength={MAX_CHARS} dir="auto"
              value={text} placeholder={t.aiPlaceholder}
              onChange={(e) => { setText(e.target.value); grow(e.target) }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text) } }} />
          </label>
          <button className="btn-primary h-12 w-12 shrink-0 justify-center p-0" disabled={busy || !text.trim()} aria-label={t.aiSend} title={t.aiSend}>
            {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <SendHorizontal aria-hidden className="rtl:-scale-x-100" />}
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="text-xs text-muted">{t.aiDisclaimer}</p>
          <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-hover underline-offset-4 hover:underline" onClick={handoff}>
            <UsersRound aria-hidden className="h-4 w-4" /> {t.aiHuman}
          </button>
        </div>
      </form>
    </div>
  )
}

function Bubble({ who, label, children }) {
  const mine = who === 'user'
  return (
    <div className={`support-msg flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
      {!mine && <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-white" aria-hidden><Bot className="h-4 w-4" /></span>}
      <div className={`max-w-[85%] rounded-3xl px-4 py-3 text-[0.95rem] leading-relaxed shadow-soft [&>*+*]:mt-2 ${mine ? 'rounded-ee-md bg-accent text-white' : 'rounded-es-md bg-white text-ink'}`} dir="auto">
        <span className="sr-only">{label}: </span>
        {children}
      </div>
    </div>
  )
}
