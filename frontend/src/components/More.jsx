// =============================================================================
// More.jsx — the two ways a page keeps extra options out of sight until someone
// asks for them. The rule: a page shows what the task needs; the rest opens here.
//   <More label hint open>  a line that opens a part of the page. hint names what is
//                           already set inside, so nothing works unseen; open forces it
//                           open, for example while a field inside needs attention
//   <Menu label items>      a "More" button with a short list of actions
// Never put a safety message, a warning or an error in here.
// Fields inside a closed part can't be focused: call reveal(field) first (reveal.js).
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { Ellipsis } from 'lucide-react'

export function More({ label, hint, open: forced = false, className = '', children, ...rest }) {
  const [wanted, setWanted] = useState(false)
  const shown = Boolean(forced) || wanted
  return (
    <details className={`more ${className}`} open={shown} {...rest}
      onToggle={(e) => { if (e.target === e.currentTarget && e.currentTarget.open !== shown) setWanted(e.currentTarget.open) }}>
      <summary onClick={(e) => { e.preventDefault(); setWanted(!shown) }}>{label}{hint || hint === 0 ? <span className="more-hint"><bdi>{hint}</bdi></span> : null}</summary>
      {/* working inside keeps it open, also when "open" is no longer needed */}
      <div className="more-body" onFocusCapture={() => setWanted(true)}>{children}</div>
    </details>
  )
}

// items: [{ label, Icon, onClick, danger?, disabled?, note? }], empty ones are skipped.
// text: words next to the dots; without it only the dots show and label is read out
// current: the open page is one of the items
export function Menu({ label, text, items, current }) {
  const ref = useRef(null)
  useEffect(() => { // a click outside or Esc closes it
    const close = (e) => {
      const el = ref.current
      if (!el?.open || (e.type === 'keydown' ? e.key !== 'Escape' : el.contains(e.target))) return
      const inside = el.contains(document.activeElement)
      el.open = false
      if (e.type === 'keydown' && inside) el.querySelector('summary').focus()
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [])
  // A button near the edge of a phone: move the list so that all of it is on the screen
  const place = (e) => {
    const list = e.currentTarget.querySelector('ul')
    list.style.transform = ''
    if (!e.currentTarget.open) return
    const { left, right } = list.getBoundingClientRect(), width = document.documentElement.clientWidth
    const by = left < 8 ? 8 - left : right > width - 8 ? width - 8 - right : 0
    if (by) list.style.transform = `translateX(${by}px)`
  }
  return (
    <details ref={ref} className="row-menu" onToggle={place}>
      <summary aria-label={label} aria-current={current ? 'page' : undefined} className={text ? 'row-menu-text' : ''}><Ellipsis aria-hidden className="h-5 w-5" />{text && <span>{text}</span>}</summary>
      <ul>{items.filter(Boolean).map(({ label: name, Icon, onClick, danger, disabled, note, ...rest }) => (
        <li key={name}>
          <button type="button" className={`side-link ${danger ? 'text-danger' : ''}`} disabled={disabled} onClick={() => { ref.current.open = false; ref.current.querySelector('summary').focus(); onClick() }} {...rest}>{Icon && <Icon aria-hidden />} <span>{name}</span></button>
          {note && <p className="px-3 pb-2 text-xs text-muted">{note}</p>}
        </li>
      ))}</ul>
    </details>
  )
}
