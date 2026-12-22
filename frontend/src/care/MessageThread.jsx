// =============================================================================
// MessageThread.jsx — the conversation between a patient and their physio, for
// both sides. A message keeps one id through every try, so "Try again" can never
// send it twice. Drafts stay in this tab. Not sent is shown as not sent.
//   me = 'patient' | 'physio';  onSend({text, session, clientId}) -> message
//   sessions = results a message can be about;  quick = editable suggestions
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { Check, CheckCheck, CircleAlert, RotateCcw, Send } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { newId } from '../sessionQueue'
import { exerciseName } from './names'
import { onDay, when } from './text'

const MAX = 1000
const read = (k) => { try { return sessionStorage.getItem(k) ?? '' } catch { return '' } }
const write = (k, v) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k) } catch { /* ignore */ } }

export default function MessageThread({ me, messages, other, canSend, onSend, draftKey, sessions = [], about, catalog, quick, footer }) {
  const { t, tr, lang, locale } = useLang()
  const c = t.care
  const [text, setText] = useState(() => read(draftKey))
  const [session, setSession] = useState(about ?? '')
  // Mine that are on the way or failed, kept in this tab like the draft. After leaving
  // the page nobody knows whether one arrived: "Try again" is safe, the id is the same.
  const outKey = `${draftKey}:out`
  const [out, setOut] = useState(() => { try { return JSON.parse(read(outKey) || '[]').map((m) => ({ ...m, state: 'failed' })) } catch { return [] } })
  const endRef = useRef(null)
  const boxRef = useRef(null)
  useEffect(() => { write(draftKey, text) }, [draftKey, text])
  useEffect(() => { write(outKey, out.length ? JSON.stringify(out) : '') }, [outKey, out])
  useEffect(() => { if (about) { setSession(about); boxRef.current?.focus() } }, [about])
  const count = messages.length + out.length
  useEffect(() => { const el = endRef.current; if (el) el.scrollTop = el.scrollHeight }, [count])

  const label = (id) => { const s = sessions.find((x) => x._id === id); return s && `${exerciseName(s, { t, lang, catalog })}, ${onDay(s.performedAt, locale)}` }

  const deliver = async (m) => {
    setOut((o) => [...o.filter((x) => x.clientId !== m.clientId), { ...m, state: 'sending' }])
    try {
      await onSend({ text: m.text, session: m.session || undefined, clientId: m.clientId })
      setOut((o) => o.filter((x) => x.clientId !== m.clientId))
    } catch (e) {
      setOut((o) => o.map((x) => (x.clientId === m.clientId ? { ...x, state: 'failed', error: e.message } : x)))
    }
  }
  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    deliver({ clientId: newId(), text: text.trim(), session })
    setText('')
    setSession('')
  }
  const discard = (m) => { setOut((o) => o.filter((x) => x.clientId !== m.clientId)); if (!text) setText(m.text) }

  const sent = new Set(messages.map((m) => m.clientId))
  if (out.some((m) => sent.has(m.clientId))) setOut(out.filter((m) => !sent.has(m.clientId))) // it did arrive
  const all = [...messages, ...out.filter((m) => !sent.has(m.clientId)).map((m) => ({ ...m, from: me }))]

  return (
    <div className="flex flex-col gap-4">
      {all.length === 0 ? <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{c.noMessages}</p> : (
        <ol ref={endRef} tabIndex={0} aria-label={c.messages} className="flex max-h-[26rem] flex-col gap-3 overflow-y-auto rounded-3xl bg-paper p-3 sm:p-4">
          {all.map((m) => {
            const mine = m.from === me
            return (
              <li key={m._id ?? m.clientId} className={`flex max-w-[88%] flex-col gap-1 ${mine ? 'items-end self-end' : 'self-start'}`}>
                <div className={`rounded-2xl px-4 py-2.5 ${mine ? 'bg-accent text-white' : 'bg-white text-ink ring-1 ring-rule'}`}>
                  {m.session && label(m.session) && <p className={`mb-1 text-xs font-semibold ${mine ? 'text-white/90' : 'text-muted'}`}>{c.about(label(m.session))}</p>}
                  <p dir="auto" className="whitespace-pre-line break-words">{m.text}</p>
                </div>
                {m.state === 'failed' ? (
                  <p role="alert" className="flex flex-wrap items-center gap-2 text-sm font-medium text-danger"><CircleAlert aria-hidden className="h-4 w-4" /> {c.notSent}{m.error && `: ${tr(m.error)}`}
                    <button className="btn-ghost px-2 text-danger" onClick={() => deliver(m)}><RotateCcw aria-hidden /> {c.retry}</button>
                    <button className="btn-ghost px-2" onClick={() => discard(m)}>{c.remove}</button></p>
                ) : (
                  <p className="flex items-center gap-1 text-xs text-muted">
                    <span>{mine ? c.you : <bdi>{m.authorName ?? other}</bdi>}{m.sentAt && ` · ${when(m.sentAt, locale)}`}</span>
                    {mine && (m.state === 'sending' ? <span role="status">· {c.sendingNow}</span> : m.seenAt ? <span className="flex items-center gap-0.5">· <CheckCheck aria-hidden className="h-3.5 w-3.5" /> {c.seen}</span> : <span className="flex items-center gap-0.5">· <Check aria-hidden className="h-3.5 w-3.5" /> {c.sent}</span>)}
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {!canSend ? <p className="notice">{c.cantSend}</p> : (
        <form onSubmit={submit} className="panel flex flex-col gap-3">
          {quick && (
            <details className="text-sm [&[open]>summary]:mb-2"><summary>{c.quick}</summary>
              <div className="flex flex-wrap gap-2">{c.quickList.map((q) => <button key={q} type="button" className="choice py-2 text-start" onClick={() => { setText((x) => (x.trim() ? `${x.trimEnd()}\n${q}` : q).slice(0, MAX)); boxRef.current?.focus() }}>{q}</button>)}</div>
            </details>
          )}
          {sessions.length > 0 && (
            <label className="field-label text-ink">{c.about('').replace(/[:՝\s]+$/, '')}
              <select className="field-sm" value={session} onChange={(e) => setSession(e.target.value)}>
                <option value="">{c.aboutNone}</option>
                {sessions.slice(0, 30).map((s) => <option key={s._id} value={s._id}>{label(s._id)}</option>)}
                {session && !sessions.slice(0, 30).some((s) => s._id === session) && <option value={session}>{label(session) ?? c.thatDay}</option>}
              </select>
            </label>
          )}
          <label className="field-label text-ink">{c.writeTo(other)}
            <textarea ref={boxRef} className="field min-h-[6rem]" maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} dir="auto" />
          </label>
          {me === 'physio' && text.trim() && (
            <div className="rounded-2xl bg-paper p-3">
              <p className="mb-2 text-xs font-semibold text-muted">{c.sendPreview}</p>
              <div className="w-fit max-w-full rounded-2xl bg-white px-4 py-2.5 text-ink ring-1 ring-rule">
                {label(session) && <p className="mb-1 text-xs font-semibold text-muted">{c.about(label(session))}</p>}
                <p dir="auto" className="whitespace-pre-line break-words">{text}</p>
              </div>
            </div>
          )}
          {text.trim() && <p className="text-xs text-muted">{c.draftKept}</p>}
          {footer}
          <button className="btn-primary self-start" disabled={!text.trim()}><Send aria-hidden className="rtl:-scale-x-100" /> {c.send}</button>
        </form>
      )}
    </div>
  )
}
