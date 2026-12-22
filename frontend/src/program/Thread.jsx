// =============================================================================
// Thread.jsx — messages between a patient and their physio. Written by a
// person, sent only by pressing Send. A message that fails stays on the page
// with "Try again"; its clientId keeps a second try from arriving twice.
// me: 'patient' | 'physio'; send(body) -> { message }; about: a past session
// { _id, label } the message belongs to.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, RotateCcw, Send, X } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { fmtWhen } from './format'

const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

export default function Thread({ messages, me, draftKey, about, onAbout, send, onSent, disabledText, labelOf, quickReplies, previewName }) {
  const { t, tr, locale } = useLang()
  const c = t.care
  const load = () => { try { return sessionStorage.getItem(draftKey) ?? '' } catch { return '' } }
  const [text, setText] = useState(load)
  const [out, setOut] = useState([]) // not (yet) delivered: { clientId, text, session, state, error }
  const [preview, setPreview] = useState(false)
  const listRef = useRef(null)
  useEffect(() => { try { if (text) sessionStorage.setItem(draftKey, text); else sessionStorage.removeItem(draftKey) } catch { /* the draft lasts until the page closes */ } }, [text, draftKey])
  useEffect(() => { listRef.current?.scrollTo(0, listRef.current.scrollHeight) }, [messages.length, out.length])

  const deliver = async (m) => {
    setOut((l) => [...l.filter((x) => x.clientId !== m.clientId), { ...m, state: 'sending' }])
    try {
      const data = await send({ text: m.text, clientId: m.clientId, session: m.session })
      setOut((l) => l.filter((x) => x.clientId !== m.clientId))
      onSent(data.message)
    } catch (e) {
      setOut((l) => l.map((x) => (x.clientId === m.clientId ? { ...x, state: 'failed', error: e.message } : x)))
    }
  }
  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    deliver({ clientId: newId(), text: text.trim(), session: about?._id })
    setText('')
    setPreview(false)
    onAbout?.(null)
  }
  const bubble = (m) => {
    const mine = m.from === me
    return (
      <li key={m._id ?? m.clientId} className={`flex max-w-[85%] flex-col gap-1 rounded-2xl px-4 py-2.5 ${mine ? 'self-end bg-accent-tint' : 'self-start bg-paper'}`}>
        <span className="text-xs font-semibold text-muted">{mine ? c.you : m.authorName}{m.createdAt && ` · ${fmtWhen(m.createdAt, locale)}`}</span>
        {m.session && labelOf?.(m.session) && <span className="text-xs text-muted">{c.about(labelOf(m.session))}</span>}
        <span dir="auto" className="whitespace-pre-wrap break-words text-ink">{m.text}</span>
        {m.state === 'sending' && <span role="status" className="flex items-center gap-1.5 text-xs"><LoaderCircle aria-hidden className="h-3.5 w-3.5 animate-spin" />{c.sending}</span>}
        {m.state === 'failed' && (
          <span role="alert" className="flex flex-wrap items-center gap-2 text-xs font-semibold text-danger">{c.notSent} {tr(m.error)}
            <button type="button" className="btn-secondary" onClick={() => deliver(m)}><RotateCcw aria-hidden /> {t.histRetry}</button>
            <button type="button" className="btn-ghost" onClick={() => { setText(m.text); setOut((l) => l.filter((x) => x.clientId !== m.clientId)) }}>{c.edit}</button>
          </span>
        )}
        {mine && !m.state && <span className="text-xs text-muted">{m.readAt ? c.seen : c.delivered}</span>}
      </li>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {messages.length + out.length === 0 ? <p className="text-sm text-muted">{me === 'physio' ? c.noMessagesPhysio : c.noMessages}</p> : (
        <ul ref={listRef} tabIndex={0} aria-label={c.messages} className="flex max-h-[26rem] flex-col gap-2 overflow-y-auto rounded-2xl">
          {messages.map(bubble)}
          {out.map((m) => bubble({ ...m, from: me }))}
        </ul>
      )}
      {disabledText ? <p className="text-sm text-muted">{disabledText}</p> : (
        <form onSubmit={submit} className="flex flex-col gap-2">
          {about && <p className="flex items-center gap-2 text-sm">{c.about(about.label)}<button type="button" className="btn-ghost px-2" aria-label={c.removeLink} onClick={() => onAbout?.(null)}><X aria-hidden /></button></p>}
          {quickReplies && (
            <div className="flex flex-wrap gap-2" role="group" aria-label={c.quickReplies}>
              {quickReplies.map((q) => <button key={q} type="button" className="chip whitespace-normal text-start ring-1 ring-muted/50 hover:bg-accent-tint" onClick={() => setText(text ? `${text} ${q}` : q)}>{q}</button>)}
            </div>
          )}
          <label className="field-label text-ink">
            {me === 'physio' ? c.writePatient : c.writePhysio}
            <textarea className="field min-h-[5rem]" dir="auto" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          {preview && text.trim() && (
            <div className="rounded-2xl p-3 ring-1 ring-muted/50"><p className="mb-1 text-xs font-semibold text-muted">{c.previewFor(previewName)}</p><p dir="auto" className="whitespace-pre-wrap text-ink">{text.trim()}</p></div>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!text.trim()}><Send aria-hidden className="rtl:-scale-x-100" /> {c.send}</button>
            {previewName && <button type="button" className="btn-secondary" disabled={!text.trim()} onClick={() => setPreview(!preview)}>{c.preview}</button>}
          </div>
          <p className="text-xs text-muted">{me === 'physio' ? c.delayPhysio : c.delay}</p>
        </form>
      )}
    </div>
  )
}
