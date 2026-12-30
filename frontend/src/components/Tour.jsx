// =============================================================================
// Tour.jsx — the first-login guide as coach marks: the screen dims, a
// spotlight moves to the real button or section each step is about (with a
// soft pulse), and a bubble next to it explains it.
//   - New accounts (user.showTour, set at sign-up) first choose their app
//     language, so the whole guide is in it. The Guide button in the header
//     reopens the guide (without the language step) at any time.
//   - Physios get the full walk-through: every dashboard tab in order. The
//     guide switches tabs itself, opens the body-model editor, and on "your
//     turn" steps lets them use the highlighted part (pose the figure, add
//     the start position, move the figure, add the end, play it); each "add"
//     step moves on by itself once they've done it.
//   - Patients get a short tour of their one page.
// Targets are found by id (dashboard tabs) or data-tour="..." on the page; a
// step whose target isn't on screen shows its bubble in the middle.
// The page isn't dimmed (it would look unusable); the target gets a teal ring.
// While the guide is open the page can't scroll, and except on "your turn"
// steps it can't be clicked either: a click nudges the bubble instead, and
// focus stays in it. Esc or Skip closes it. Finishing or skipping is
// saved on the server, so it doesn't open again on another device.
// =============================================================================

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { Hand } from 'lucide-react'
import { STAGE_TABS } from '../pages/physio/stageTabs'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import { APP_LANGS, useLang } from '../i18n/AppLanguage'

const RECORD = '[data-tour="cx-record"]' // the "Create an exercise" card opens the editor
// The editor's steps: open it first, then go to step n
const at = (n) => [RECORD, `[data-tour="cx-stage-${n}"]`]
// A dashboard page's button: side bar, phone bar, or "More" on phones
const tabOf = (key) => [`#tab-${key}`, `#phone-tab-${key}`, '[data-tour="more"]']
const positions = () => document.querySelectorAll('[data-tour="mq-frames"] li').length

// One entry per step text (t.tourPhysio / t.tourPatient), same order.
//   t: selectors, first one on screen wins · tab: dashboard tab to show
//   section: label above the title · open: click these (first one there) if the target is missing
//   hands: "your turn", the page stays usable · until: moves on once true
const PHYSIO = [
  { t: ['[data-tour="guide"]'], tab: 'patients', section: 'overview' },
  { t: ['[data-tour="tabs"]', '[data-tour="tabs-phone"]'], tab: 'patients', section: 'overview' },
  { t: ['#tab-billing', '[data-tour="account"]', '[data-tour="more"]'], tab: 'patients' }, // the payment ID is on the Billing page
  { t: ['[data-tour="invite"]', ...tabOf('patients')], tab: 'patients' }, // the invite panel appears once verified
  { t: ['[data-tour="flags"]'], tab: 'patients' },
  { t: ['[data-tour="patients"]'], tab: 'patients' },
  { t: ['[data-tour="edit-exercises"]', '[data-tour="patients"]'], tab: 'patients' }, // a patient card, if any
  { t: tabOf('custom'), tab: 'custom' },
  { t: [RECORD, '[data-tour="mq-figure"]'], tab: 'custom' },
  { t: ['[data-tour="mq-figure"]'], tab: 'custom', open: at(1), hands: true },
  { t: ['[data-tour="mq-add"]'], tab: 'custom', open: at(1), hands: true, until: () => positions() >= 1 }, // start
  { t: ['[data-tour="mq-figure"]'], tab: 'custom', open: at(1), hands: true },                          // pose the end
  { t: ['[data-tour="mq-add"]'], tab: 'custom', open: at(1), hands: true, until: () => positions() >= 2 }, // end
  { t: ['[data-tour="mq-play"]'], tab: 'custom', open: at(1), hands: true },
  { t: ['[data-tour="cx-detected"]'], tab: 'custom', open: at(2) },
  { t: ['[data-tour="cx-text"]'], tab: 'custom', open: at(3) },
  { t: ['[data-tour="cx-try"]'], tab: 'custom', open: at(4) },
  { t: ['[data-tour="cx-save"]'], tab: 'custom', open: at(4) },
  { t: tabOf('profile'), tab: 'profile' },
  { t: tabOf('verification'), tab: 'verification' },
  { t: ['[data-tour="docs"]'], tab: 'verification' },
  { t: tabOf('billing'), tab: 'billing' },
  { t: tabOf('aid'), tab: 'aid' },
  { t: tabOf('help'), tab: 'help' },
  { t: tabOf('feedback'), tab: 'feedback' },
  { t: ['[data-tour="guide"]'], section: 'none' },
]
const PATIENT = [
  { t: ['[data-tour="guide"]'] },
  { t: ['[data-tour="physio"]', '[data-tour="nav-care"]'] },
  { t: ['[data-tour="exercises"]', '[data-tour="nav-today"]'] },
  { t: [] }, // "stop if it hurts": no single place, bubble in the middle
  { t: ['[data-tour="physios"]', '[data-tour="nav-care"]'] },
]

const PAD = 8      // space around the highlighted element
const GAP = 14     // between the spotlight and the bubble
const CARD_W = 340
const MARGIN = 12  // keep the bubble this far from the screen edges

const visible = (el) => el && el.getClientRects().length > 0
const findTarget = (selectors) => selectors.map((s) => document.querySelector(s)).find(visible) ?? null
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)))
const TICK_MS = 100 // how often the guide looks for its target (cheap: one lookup)
const sameBox = (a, b) => a === b || (a && b && ['x', 'y', 'w', 'h'].every((k) => Math.round(a[k]) === Math.round(b[k])))
const currentTab = () => new URLSearchParams(window.location.search).get('tab') || 'patients'

export default function Tour({ open, onClose }) {
  const { user, setUser } = useAuth()
  const { t, lang, setLang } = useLang()
  const navigate = useNavigate()
  const [phase, setPhase] = useState('steps') // 'lang' (first time) | 'steps'
  const [step, setStep] = useState(0)
  const [box, setBox] = useState(null)        // spotlight, in viewport pixels (null = no target)
  const [cardH, setCardH] = useState(0)
  const cardRef = useRef(null)
  const primaryRef = useRef(null)
  const isPhysio = user.role === 'physio'
  // Before a payment, only the steps about pages that are open
  const tabs = isPhysio && STAGE_TABS[user.stage]
  const shown = (isPhysio ? PHYSIO : PATIENT).map((c, i) => [c, (isPhysio ? t.tourPhysio : t.tourPatient)[i]])
    .filter(([c]) => !tabs || !c.tab || c.section === 'overview' || tabs.includes(c.tab))
  const steps = shown.map(([, text]) => text)
  const config = shown.map(([c]) => c)
  const cfg = phase === 'steps' ? config[step] : null
  const last = step === steps.length - 1
  const [nudge, setNudge] = useState(false)

  const close = useCallback((finished) => {
    onClose()
    if (user.showTour) {
      setUser({ ...user, showTour: undefined })
      api('/auth/tour-done', { method: 'PUT' }).catch(() => {}) // worst case it shows once more
    }
    // a new physio's next step is verification
    if (finished && isPhysio && user.verification?.status !== 'approved') navigate('/?tab=verification')
  }, [onClose, user, setUser, isPhysio, navigate])

  // Opening: new accounts choose their language first
  useEffect(() => {
    if (!open) return
    setStep(0)
    setPhase(user.showTour ? 'lang' : 'steps')
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps -- only when it opens

  // The app behind can't be clicked or tabbed into, except on "your turn" steps
  useEffect(() => {
    if (!open) return
    const root = document.getElementById('root')
    root.inert = !cfg?.hands
    document.documentElement.classList.add('tour-lock') // no scrolling while a step is pinned
    const onKey = (e) => { if (e.key === 'Escape') close(false) }
    document.addEventListener('keydown', onKey)
    return () => {
      root.inert = false
      document.documentElement.classList.remove('tour-lock')
      document.removeEventListener('keydown', onKey)
    }
  }, [open, cfg, close])

  // Each step: show its dashboard tab, then (once its target is there) bring it into view
  const scrolled = useRef({ step: -1, at: 0, tries: 0 })
  const doneAtStart = useRef(false)
  const [late, setLate] = useState(false) // the target had its time to load: show the bubble without it
  useEffect(() => {
    if (!open || !cfg) return
    scrolled.current = { step: -1, at: 0, tries: 0 }
    setLate(false)
    const timer = setTimeout(() => setLate(true), 800)
    doneAtStart.current = !!cfg.until?.() // already done (e.g. came back to it): don't skip ahead
    if (cfg.tab && currentTab() !== cfg.tab) navigate(cfg.tab === 'patients' ? '/' : `/?tab=${cfg.tab}`, { replace: true })
    if (!cfg.hands) primaryRef.current?.focus({ preventScroll: true })
    return () => clearTimeout(timer)
  }, [open, cfg, navigate])

  // Find the target and keep the ring on it if the page changes (loads, resizes)
  useEffect(() => {
    if (!open) return
    let advancing
    const tick = () => {
      const el = cfg ? findTarget(cfg.t) : null
      if (cfg && !el && cfg.open) findTarget(cfg.open)?.click() // e.g. open the body-model editor
      // scroll to it once; again (up to 3 times) if the page grew and pushed it off screen
      const s = scrolled.current
      const top = el?.getBoundingClientRect().top
      const drifted = el && s.step === step && (top < 0 || top > window.innerHeight * 0.7) && Date.now() - s.at > 800 && s.tries < 3
      if (el && (s.step !== step || drifted)) {
        scrolled.current = { step, at: Date.now(), tries: s.step === step ? s.tries + 1 : 0 }
        // the header hides while scrolling down: go to the top to show its buttons
        if (el.closest('header')) window.scrollTo({ top: 0, behavior: 'instant' })
        // inline: centres a tab inside the sideways-scrolling tab row too;
        // a tall section starts at the top of the screen, so its heading is lit
        else {
          const tall = el.getBoundingClientRect().height > window.innerHeight * 0.6
          el.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'center', behavior: 'instant' }) // the site scrolls smoothly by default: laggy here, and stalls under the scroll lock
        }
      }
      if (cfg?.until && !doneAtStart.current && !advancing && cfg.until()) {
        advancing = setTimeout(() => setStep((s) => s + 1), 700) // let them see the result first
      }
      const r = el?.getBoundingClientRect()
      // a very tall section: light up its top part (heading), not the whole page;
      // "your turn" steps light up all of it (it's what they work on)
      const maxH = cfg?.hands ? window.innerHeight - 2 * MARGIN : window.innerHeight * 0.45
      const next = r ? { x: r.left - PAD, y: r.top - PAD, w: r.width + 2 * PAD, h: Math.min(r.height + 2 * PAD, maxH) } : null
      setBox((b) => (sameBox(b, next) ? b : next))
      const h = cardRef.current?.offsetHeight ?? 0
      setCardH((c) => (c === h ? c : h))
    }
    tick()
    const timer = setInterval(tick, TICK_MS)
    return () => { clearInterval(timer); clearTimeout(advancing) }
  }, [open, cfg, step])

  if (!open) return null

  // Bubble below the spotlight if it fits, else above, else beside it (wide
  // screens), else on the side with more room; centred when there's no target
  const vw = window.innerWidth
  const vh = window.innerHeight
  const w = Math.min(CARD_W, vw - 2 * MARGIN)
  let top = (vh - cardH) / 2
  let left = (vw - w) / 2
  let arrow = null // { x, y } inside the bubble, where its point sits
  if (box) {
    const room = {
      below: vh - (box.y + box.h) - GAP - MARGIN,
      above: box.y - GAP - MARGIN,
      right: vw - (box.x + box.w) - GAP - MARGIN,
      left: box.x - GAP - MARGIN,
    }
    const side = room.below >= cardH ? 'below' : room.above >= cardH ? 'above'
      : room.right >= w ? 'right' : room.left >= w ? 'left'
        : room.below >= room.above ? 'below' : 'above'
    if (side === 'below' || side === 'above') {
      top = clamp(side === 'below' ? box.y + box.h + GAP : box.y - GAP - cardH, MARGIN, vh - cardH - MARGIN)
      left = clamp(box.x + box.w / 2 - w / 2, MARGIN, vw - w - MARGIN)
      arrow = { x: clamp(box.x + box.w / 2 - left, 24, w - 24), y: side === 'below' ? 0 : cardH }
    } else {
      left = side === 'right' ? box.x + box.w + GAP : box.x - GAP - w
      top = clamp(box.y + box.h / 2 - cardH / 2, MARGIN, vh - cardH - MARGIN)
      arrow = { x: side === 'right' ? 0 : w, y: clamp(box.y + box.h / 2 - top, 24, cardH - 24) }
    }
  }
  // while a step's target is still loading, wait a moment rather than flash the bubble in the middle
  const waiting = cfg?.t.length > 0 && !box && !late

  const sectionName = (c) => {
    if (!isPhysio || c.section === 'none') return null
    if (c.section === 'overview') return t.tourOpen
    return { patients: t.tabPatients, custom: t.tabCustom, profile: t.tabProfile, verification: t.tabVerification, billing: t.tabBilling, aid: t.tabAid, help: t.helpTitle, feedback: t.fbTitle }[c.tab]
  }

  const card = (children) => (
    <div ref={cardRef} role="dialog" aria-modal={!cfg?.hands} aria-labelledby="tour-title" aria-describedby="tour-text"
      className={`tour-card pointer-events-auto ${nudge ? 'tour-nudge' : ''}`} onAnimationEnd={() => setNudge(false)}
      style={{ top, left, width: w, visibility: waiting ? 'hidden' : undefined }}>
      {arrow && <span aria-hidden className="tour-arrow" style={{ left: arrow.x, top: arrow.y }} />}
      {children}
    </div>
  )

  let body
  if (phase === 'lang') {
    body = card(<>
      <h2 id="tour-title" className="text-lg font-semibold">{t.chooseLangTitle}</h2>
      <p id="tour-text" className="mt-1.5 text-sm text-muted">{t.chooseLangText}</p>
      <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-labelledby="tour-title">
        {APP_LANGS.map((l) => (
          <button key={l.code} lang={l.code} dir={l.dir} aria-pressed={lang === l.code} onClick={() => setLang(l.code)}
            className={`rounded-2xl px-3 py-2.5 text-sm font-semibold ring-1 transition ${lang === l.code ? 'bg-accent text-white ring-accent' : 'bg-white text-ink ring-ink/15 hover:ring-accent/50'}`}>
            {l.label}
          </button>
        ))}
      </div>
      <button ref={primaryRef} autoFocus className="btn-primary mt-4 w-full" onClick={() => setPhase('steps')}>{t.tourContinue}</button>
    </>)
  } else {
    const [title, text] = steps[step]
    const section = sectionName(cfg)
    body = card(<>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold text-muted">
          {section && <span className="text-accent">{section} · </span>}{t.tourOf(step + 1, steps.length)}
        </p>
        {!last && <button className="text-sm font-semibold text-muted underline-offset-4 hover:text-ink hover:underline" onClick={() => close(false)}>{t.tourSkip}</button>}
      </div>
      <div aria-live="polite">
        {cfg.hands && <p className="pill-ok mt-2 w-fit"><Hand aria-hidden /> {t.tourYourTurn}</p>}
        <h2 id="tour-title" className="mt-2 text-lg font-semibold leading-snug">{title}</h2>
        <p id="tour-text" className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap gap-1" aria-hidden>
          {steps.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-4 bg-accent' : 'w-1.5 bg-ink/15'}`} />)}
        </div>
        <div className="flex shrink-0 gap-2">
          {step > 0 && <button className="btn-secondary px-4 py-2 text-sm" onClick={() => setStep(step - 1)}>{t.tourBack}</button>}
          <button ref={primaryRef} className="btn-primary px-4 py-2 text-sm" onClick={() => (last ? close(true) : setStep(step + 1))}>
            {last ? t.tourDone : t.tourNext}
          </button>
        </div>
      </div>
    </>)
  }

  return createPortal(
    // "your turn" steps: clicks go through to the page (only the bubble catches them);
    // other steps: a click on the page nudges the bubble
    <div className={`fixed inset-0 z-[70] ${cfg?.hands ? 'pointer-events-none' : ''}`} onClick={(e) => e.target === e.currentTarget && setNudge(true)}>
      {box && phase === 'steps' && <div aria-hidden className="tour-spot" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />}
      {body}
    </div>,
    document.body,
  )
}
