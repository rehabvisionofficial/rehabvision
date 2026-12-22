// =============================================================================
// ExercisePicker.jsx — the physio's "Exercise" field when building a patient's
// plan (pages/physio/ProgramEditor.jsx). A searchable list instead of a long dropdown: type a
// name or a joint in any app language, or narrow by joint with the chips.
// Built-in exercises first, then the physio's own (My exercises tab).
//
// Keyboard: Enter, Space or ↓ opens it (typing a letter on the field opens it
// with that letter); ↑/↓ move, Home/End jump, Enter picks, Esc closes.
// ARIA combobox pattern: the search box owns a listbox; the number of results
// is announced. The open animation is skipped with "reduce motion" (index.css).
// Matching rules live in exerciseSearch.js (tested).
// =============================================================================

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { getStrings } from '../i18n/messages'
import { JOINTS, jointOf, searchExercises } from './exerciseSearch'

const JOINT_KEY = { shoulder: 'cxShoulder', elbow: 'cxElbow', hip: 'cxHip', knee: 'cxKnee', ankle: 'cxAnkle', wrist: 'cxWrist', hand: 'cxHand' }

export default function ExercisePicker({ catalog, value, onChange, label }) {
  const { t, lang } = useLang()
  const uid = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [joint, setJoint] = useState(null)
  const [active, setActive] = useState(0)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  // Every exercise, named in the app language (physio-made: as they wrote it)
  const items = useMemo(() => {
    const names = getStrings(lang).exercises
    return catalog.exercises.map((ex) => {
      const j = jointOf(ex)
      return {
        id: ex.id,
        custom: !!ex.custom,
        name: ex.custom ? ex.name : (names[ex.id] ?? ex.name),
        alt: ex.custom ? [] : [ex.name], // the English catalog name always works too
        joint: j,
        jointName: j ? t[JOINT_KEY[j]] : '',
      }
    })
  }, [catalog, lang, t])
  const joints = JOINTS.filter((j) => items.some((x) => x.joint === j))
  const current = items.find((x) => x.id === value)

  const found = useMemo(() => searchExercises(items, query, joint), [items, query, joint])
  const builtIn = found.filter((x) => !x.custom)
  const mine = found.filter((x) => x.custom)
  const flat = [...builtIn, ...mine] // keyboard order = what is shown
  const optionId = (x) => `${uid}-opt-${x.id}`

  const show = (startQuery = '') => {
    setQuery(startQuery)
    setJoint(null)
    setActive(startQuery ? 0 : Math.max(0, [...items.filter((x) => !x.custom), ...items.filter((x) => x.custom)].findIndex((x) => x.id === value)))
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) buttonRef.current?.focus()
  }
  const pick = (x) => {
    if (x.id !== value) onChange(x.id)
    close()
  }

  // Focus the search box on open; close on a click outside
  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) close(false) }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  // Keep the highlighted option in view
  useEffect(() => {
    if (!open || !flat[active]) return
    document.getElementById(optionId(flat[active]))?.scrollIntoView({ block: 'nearest' })
  })

  const onSearchKey = (e) => {
    const n = flat.length
    if (e.key === 'ArrowDown') { e.preventDefault(); if (n) setActive((a) => (a + 1) % n) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) setActive((a) => (a - 1 + n) % n) }
    else if (e.key === 'Home' && !query) { e.preventDefault(); setActive(0) }
    else if (e.key === 'End' && !query) { e.preventDefault(); setActive(Math.max(0, n - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (flat[active]) pick(flat[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (e.key === 'Tab') close(false)
  }

  const onButtonKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show() }
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); show(e.key) }
  }

  const option = (x) => {
    const i = flat.indexOf(x)
    const selected = x.id === value
    return (
      <li key={x.id} id={optionId(x)} role="option" aria-selected={selected}
        className={`ex-option ${i === active ? 'ex-option-active' : ''}`}
        onPointerDown={(e) => e.preventDefault() /* keep focus in the search box */}
        onPointerMove={() => i !== active && setActive(i)}
        onClick={() => pick(x)}>
        <span className="min-w-0 flex-1 truncate" dir={x.custom ? 'auto' : undefined}>{x.name}</span>
        {x.jointName && <span className="ex-option-joint">{x.jointName}</span>}
        <Check aria-hidden className={`h-4 w-4 shrink-0 text-accent ${selected ? '' : 'invisible'}`} />
      </li>
    )
  }
  const group = (title, list) => list.length > 0 && (
    <li role="presentation">
      <p className="ex-group-title" aria-hidden>{title}</p>
      <ul role="group" aria-label={title}>{list.map(option)}</ul>
    </li>
  )

  return (
    <div ref={rootRef} className="field-label relative w-full min-w-0 sm:w-auto">
      <span id={`${uid}-label`}>{label}</span>
      <button ref={buttonRef} type="button" className="field-sm ex-picker-button"
        aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${uid}-label ${uid}-value`}
        onClick={() => (open ? close() : show())} onKeyDown={onButtonKey}>
        <span id={`${uid}-value`} className="min-w-0 flex-1 truncate text-start" dir={current?.custom ? 'auto' : undefined}>
          {current?.name ?? t.exPickChoose}
        </span>
        <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="ex-picker-pop">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input ref={inputRef} type="search" className="field-sm w-full ps-9 pe-9 font-normal normal-case tracking-normal"
              role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls={`${uid}-list`}
              aria-activedescendant={flat[active] ? optionId(flat[active]) : undefined}
              aria-label={t.exPickSearch} placeholder={t.exPickPlaceholder} autoComplete="off" spellCheck={false}
              value={query} onChange={(e) => { setQuery(e.target.value); setActive(0) }} onKeyDown={onSearchKey} />
            {query && (
              <button type="button" className="ex-clear" aria-label={t.cxReset}
                onClick={() => { setQuery(''); setActive(0); inputRef.current?.focus() }}>
                <X aria-hidden className="h-4 w-4" />
              </button>
            )}
          </div>

          {joints.length > 1 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[null, ...joints].map((j) => (
                <button key={j ?? 'all'} type="button" aria-pressed={joint === j}
                  className={`ex-chip ${joint === j ? 'ex-chip-on' : ''}`}
                  onClick={() => { setJoint(j); setActive(0); inputRef.current?.focus() }}>
                  {j ? t[JOINT_KEY[j]] : t.exPickAll}
                </button>
              ))}
            </div>
          )}

          <p className="sr-only" aria-live="polite">{t.exPickCount(flat.length)}</p>
          <ul ref={listRef} id={`${uid}-list`} role="listbox" aria-label={label} className="ex-list">
            {group(t.exPickBuiltIn, builtIn)}
            {group(t.tabCustom, mine)}
          </ul>
          {flat.length === 0 && (
            <div className="flex flex-wrap items-center gap-2 px-3 py-4 text-sm font-normal text-muted">
              <p>{query ? t.exPickNone(query.trim()) : t.exPickCount(0)}</p>
              {/* a joint filter may be hiding the match: one click to search every joint */}
              {joint && (
                <button type="button" className="ex-chip" onClick={() => { setJoint(null); setActive(0); inputRef.current?.focus() }}>
                  {t.exPickAll}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
