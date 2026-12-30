// =============================================================================
// BodyEditor.jsx — PREVIEW of the new exercise body editor. Takes the same { recording, onChange }
// as components/Mannequin.jsx, so the two can be swapped. Start and peak are there from the
// beginning; pick a joint, drag its handle, play. English only until the team chooses it.
// The turning movements have no place in the exercise format yet: local drafts keep
// them (motion.js). The limits here are what the figure can show, not clinical limits.
// =============================================================================

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { ArrowLeftRight, Copy, FolderOpen, Pause, Play, Plus, Redo2, RotateCcw, Save, Trash2, Undo2, ZoomIn, ZoomOut } from 'lucide-react'
import { More } from '../components/More'
import { MAX_FRAMES, detectMovement } from '../pose/mannequin'
import BodyStage from './BodyStage'
import { START, copySide, drafts, fromRecording, insertAt, lostIn, mirrorMotion, moving, newMotion, poseAt, removeDraft, removeKey, saveDraft, setAngle, setPose, setTime, timing, toRecording } from './motion'
import { proposeParts } from './parts'
import { EXTRA, limitOf } from './rig'

const JOINTS = { // joint: its name and only the movements it has
  Shoulder: ['Shoulder', [['Shoulder', 'Forward', 'back'], ['ShoulderAbd', 'Out to the side', 'across'], ['ShoulderRot', 'Turn in', 'out']]],
  Elbow: ['Elbow', [['Elbow', 'Bend'], ['Forearm', 'Turn the palm']]],
  Wrist: ['Wrist', [['Wrist', 'Bend to the palm', 'back']]],
  Fingers: ['Hand', [['Fingers', 'Close the fist']]],
  trunk: ['Trunk', [['trunkBend', 'Bend the back forward', 'backward'], ['trunk', 'Lean from the hips', 'back'], ['trunkSide', 'Lean to the left', 'right'], ['trunkTwist', 'Turn to the left', 'right']]],
  Hip: ['Hip', [['Hip', 'Forward', 'back'], ['HipAbd', 'Out to the side', 'across'], ['HipRot', 'Turn in', 'out']]],
  Knee: ['Knee', [['Knee', 'Bend']]],
  Ankle: ['Ankle', [['Ankle', 'Toes up', 'down']]],
}
const jointOf = (key) => (key.startsWith('trunk') ? 'trunk' : Object.keys(JOINTS).find((j) => JOINTS[j][1].some(([k]) => k === key.slice(1))))
const nameOf = (key) => { const j = jointOf(key), row = JOINTS[j][1].find(([k]) => (j === 'trunk' ? k === key : k === key.slice(1))), text = `${JOINTS[j][0]}: ${row[1].toLowerCase()}`; return j === 'trunk' ? text : `${key[0] === 'r' ? 'Right' : 'Left'} ${text.toLowerCase()}` }
const MOVES = { elbow_flexion: 'elbow bend', shoulder_elevation: 'arm raise', hip_flexion_extension: 'hip forward or back', hip_abduction: 'leg out to the side', knee_flexion: 'knee bend', ankle_dorsiflexion: 'toes up', ankle_plantarflexion: 'toes down', wrist_flexion_extension: 'wrist bend', finger_flexion: 'closing the hand' }
const FOLLOWS = { elbow_flexion: ['Elbow'], shoulder_elevation: ['Shoulder', 'ShoulderAbd'], hip_flexion_extension: ['Hip'], hip_abduction: ['HipAbd'], knee_flexion: ['Knee'], ankle_dorsiflexion: ['Ankle'], ankle_plantarflexion: ['Ankle'], wrist_flexion_extension: ['Wrist'], finger_flexion: ['Fingers'] }

const legs = { rHipAbd: 6, lHipAbd: 6 }
const both = (o) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => [['r' + k, v], ['l' + k, v]]))
const made = (name, key, a, b, hold = 0) => () => ({ ...newMotion(), name, key, keys: [{ pose: { ...START, ...legs, ...a }, move: 0, hold: 0 }, { pose: { ...START, ...legs, ...b }, move: 1.6, hold }], back: 1.8 })
const EXAMPLES = [
  ['Elbow curl', made('Elbow curl', 'rElbow', { rElbow: 8 }, { rElbow: 125 })],
  ['Shoulder raise', made('Shoulder raise', 'rShoulderAbd', { rForearm: 70, lForearm: 70 }, { rForearm: 70, lForearm: 70, rShoulderAbd: 95, rElbow: 6 }, 0.5)],
  ['Squat', made('Squat', 'rKnee', both({ Hip: 0, HipAbd: 9 }), { ...both({ Hip: 100, HipAbd: 12, Knee: 95, Ankle: 27, Shoulder: 108 }), trunk: 32 }, 0.4)],
  ['Back bend', made('Back bend', 'trunkBend', {}, { ...both({ Shoulder: 62 }), trunkBend: 70 }, 0.4)],
]

const reducer = (s, a) => {
  if (a.type === 'undo') return s.past.length ? { past: s.past.slice(0, -1), now: s.past.at(-1), future: [s.now, ...s.future] } : s
  if (a.type === 'redo') return s.future.length ? { past: [...s.past, s.now], now: s.future[0], future: s.future.slice(1) } : s
  return a.motion === s.now ? s : { past: a.join ? s.past : [...s.past.slice(-99), s.now], now: a.motion, future: [] }
}
const chip = (on) => `rounded-full px-3 py-1.5 text-sm font-semibold ${on ? 'bg-ink text-white' : 'bg-white text-ink ring-1 ring-rule hover:bg-accent-tint'}`

// One movement of the joint: name, slider, exact degrees, one degree at a time
function Row({ id, label, back, value, on, extra, onPick, onSet }) {
  const [lo, hi] = limitOf(id), [typed, setTyped] = useState(null), fresh = useRef(true)
  const commit = () => { if (typed !== null && typed !== '' && Number.isFinite(Number(typed))) onSet(Number(typed), true); setTyped(null) }
  return (
    <div className={`flex flex-col gap-2 rounded-2xl p-3 ring-1 ${on ? 'bg-white ring-accent' : 'bg-white/60 ring-rule'}`}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="text-start text-sm font-semibold text-ink" aria-pressed={on} onClick={onPick}>{label}{back && <span className="font-normal text-muted"> (minus: {back})</span>}</button>
        {extra && <span className="rounded-full bg-amber-tint px-2 py-0.5 text-xs font-semibold text-amber-ink">Draft only</span>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <input type="range" className="mq-range min-w-0 flex-1 max-sm:basis-full" min={lo} max={hi} value={value} aria-label={`${nameOf(id)}, degrees`} aria-valuetext={`${value} degrees`}
          onFocus={onPick} onPointerDown={() => { fresh.current = true }} onKeyDown={() => { fresh.current = true }} onChange={(e) => { onSet(Number(e.target.value), fresh.current); fresh.current = false }} />
        <button type="button" className="h-9 w-9 shrink-0 rounded-full bg-paper font-bold text-ink disabled:opacity-40" disabled={value <= lo} aria-label={`${nameOf(id)}: one degree less`} onClick={() => onSet(value - 1, true)}>−</button>
        <label className="flex items-center gap-1 text-sm font-semibold tabular-nums text-ink">
          <input type="number" inputMode="numeric" className="field-sm w-[4.5rem] text-end" min={lo} max={hi} value={typed ?? value} aria-label={`${nameOf(id)}, exact degrees`}
            onFocus={(e) => { onPick(); e.target.select() }} onChange={(e) => setTyped(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit() } if (e.key === 'Escape') setTyped(null) }} />°
        </label>
        <button type="button" className="h-9 w-9 shrink-0 rounded-full bg-paper font-bold text-ink disabled:opacity-40" disabled={value >= hi} aria-label={`${nameOf(id)}: one degree more`} onClick={() => onSet(value + 1, true)}>+</button>
      </div>
    </div>
  )
}

const Seconds = ({ label, value, min, max, onSet }) => (
  <label className="flex items-center justify-between gap-2 text-sm font-medium text-ink">{label}
    <span className="flex items-center gap-1"><input type="number" className="field-sm w-20 text-end" min={min} max={max} step="0.1" value={value} onChange={(e) => e.target.value !== '' && onSet(Number(e.target.value))} /> s</span>
  </label>
)

// motion + onMotion: the same editor with the full movement, for "Create by demonstration" (bare: without examples and drafts;
// tracked: { movement, side } the therapist already chose, so it is not guessed again from the largest angle)
export default function BodyEditor({ recording, onChange, motion: given, onMotion, bare = false, tracked = null }) {
  const [{ past, now: motion, future }, act] = useReducer(reducer, null, () => ({ past: [], now: given ?? fromRecording(recording), future: [] }))
  const [sel, setSel] = useState(motion.keys.length - 1), at = Math.min(sel, motion.keys.length - 1)
  const [active, setActive] = useState(() => { const all = moving(motion); return (all.find((m) => tracked && m.key[0] === tracked.side[0] && FOLLOWS[tracked.movement].includes(m.key.slice(1))) ?? all[0])?.key ?? 'rElbow' }), joint = jointOf(active), side = active[0] === 'l' ? 'l' : 'r'
  const [playing, setPlaying] = useState(false), [slow, setSlow] = useState(false)
  const [view, setView] = useState({ name: 'quarter' }), [close, setClose] = useState(null), [openView, setOpenView] = useState(1)
  const [shelf, setShelf] = useState(() => drafts()), [draftId, setDraftId] = useState(null), [said, setSaid] = useState('')
  const api = useRef(null), clock = useRef(0), scrub = useRef(null), readout = useRef(null), times = useMemo(() => timing(motion), [motion])

  const set = useCallback((next, join = false) => { setPlaying(false); act({ type: 'set', motion: next, join }) }, [])
  const sent = useRef(motion), send = useRef(null); send.current = (m) => { onMotion?.(m); onChange?.(toRecording(m, recording)) }
  useEffect(() => { if (sent.current === motion) return; sent.current = motion; send.current(motion) }, [motion])

  const paint = useCallback((t) => { clock.current = t; if (scrub.current) scrub.current.value = t; if (readout.current) readout.current.textContent = `${t.toFixed(1)} / ${times.total.toFixed(1)} s` }, [times])
  useEffect(() => { if (!playing) paint(times.at[at].reach) }, [at, times, playing, paint])
  useEffect(() => {
    if (!playing) return
    let raf, last = performance.now(); if (clock.current >= times.total) clock.current = 0
    const tick = (n) => { const t = (clock.current + ((n - last) / 1000) * (slow ? 0.5 : 1)) % times.total; last = n; paint(t); api.current?.show(poseAt(motion, t)); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf)
  }, [playing, motion, times, slow, paint])

  const pick = (key) => { setPlaying(false); setActive(key); if (close) setClose(jointAt(key)) }
  const jointAt = (key) => (jointOf(key) === 'trunk' ? 'trunk' : key[0] + jointOf(key))
  const pickJoint = (j, s = side) => pick((j === 'trunk' ? '' : s) + JOINTS[j][1][0][0])
  const angle = (key, v, fresh) => { setActive(key); set(setAngle(motion, at, key, v), !fresh) }
  const pickKey = (i) => { setPlaying(false); setSel(i) }
  const say = (x) => { setSaid(x); setTimeout(() => setSaid((y) => (y === x ? '' : y)), 4000) }
  const load = (m, key) => { set({ ...m, key: undefined }); setSel(m.keys.length - 1); setClose(null); setView((v) => ({ ...v })); setActive(key ?? moving(m)[0]?.key ?? 'rElbow') }

  const guess = useMemo(() => detectMovement(toRecording(motion)), [motion]), moves = useMemo(() => moving(motion), [motion]), lost = useMemo(() => lostIn(motion), [motion])
  const own = tracked && moves.find((m) => m.key[0] === tracked.side[0] && FOLLOWS[tracked.movement].includes(m.key.slice(1)))
  const found = tracked ? (own ? { ...tracked, startAngle: own.from, endAngle: own.to } : null) : guess
  const followed = found ? FOLLOWS[found.movement].map((k) => (found.side === 'left' ? 'l' : 'r') + k) : [], joined = useMemo(() => (found ? proposeParts(toRecording(motion), found) : null), [motion, found?.movement, found?.side]) // eslint-disable-line react-hooks/exhaustive-deps
  const withIt = moves.filter((m) => !followed.includes(m.key) && joined?.parts.some((p) => p.on && p.side[0] === m.key[0] && FOLLOWS[p.movement]?.includes(m.key.slice(1))))
  const turnsToo = joined?.choice === 'alternating' ? moves.filter((m) => m.key[0] !== found.side[0] && joined.parts.some((p) => p.on && FOLLOWS[p.movement]?.includes(m.key.slice(1)))) : []
  const shownOnly = moves.filter((m) => !followed.includes(m.key) && !withIt.includes(m) && !turnsToo.includes(m))
  const keyName = (i) => (i === 0 ? 'Start' : i === motion.keys.length - 1 ? 'Peak' : `Position ${i + 1}`)
  const pose = motion.keys[at].pose

  return (
    <div className="flex flex-col gap-4" data-body-editor lang="en" dir="ltr">
      {!bare && <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-accent-tint px-3 py-1 text-xs font-bold text-accent">Preview</span>
        <span className="text-sm text-muted">Begin with</span>
        {EXAMPLES.map(([name, make]) => <button key={name} type="button" className={chip(false)} onClick={() => { const m = make(); load(m, m.key); setDraftId(null) }}>{name}</button>)}
      </div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(19rem,1fr)] lg:items-start">
        <div className="flex flex-col gap-3 lg:sticky lg:top-20">
          <div className="relative aspect-[4/5] max-h-[40rem] w-full overflow-hidden rounded-3xl bg-gradient-to-b from-white to-[#E9F0F7] ring-1 ring-rule">
            <BodyStage api={api} pose={pose} start={motion.keys[0].pose} active={active} playing={playing} view={view} close={close} poses={motion.keys.map((k) => k.pose)}
              label={`3D body, ${keyName(at).toLowerCase()} position. ${nameOf(active)} ${pose[active]} degrees.`} onDrag={(k, v, fresh) => angle(k, v, fresh)}
              onPick={(j) => pickJoint(j === 'trunk' ? j : j.slice(1), j[0] === 'l' ? 'l' : 'r')} onTurned={setOpenView} />
            <div className="absolute inset-x-2 top-2 flex items-center gap-1 sm:inset-x-3 sm:top-3 sm:gap-1.5" role="group" aria-label="View">
              {[['front', 'Front'], ['quarter', 'Three-quarter'], ['side', 'Side']].map(([v, text]) => <button key={v} type="button" aria-pressed={view.name.replace('Left', '') === v && !close} className={chip(view.name.replace('Left', '') === v && !close)} onClick={() => { setClose(null); setView({ name: v === 'front' ? v : side === 'l' && joint !== 'trunk' ? `${v}Left` : v }) }}>{v === 'quarter' ? <><span aria-hidden className="sm:hidden">¾</span><span className="max-sm:sr-only">{text}</span></> : text}</button>)}
              <button type="button" className={`${chip(Boolean(close))} ms-auto inline-flex items-center gap-1.5`} aria-pressed={Boolean(close)} onClick={() => setClose(close ? null : jointAt(active))}>{close ? <ZoomOut aria-hidden className="h-4 w-4" /> : <ZoomIn aria-hidden className="h-4 w-4" />}<span className="max-sm:sr-only">{close ? 'Whole body' : 'Close up'}</span></button>
            </div>
            {!playing && <p className="pointer-events-none absolute bottom-2 start-2 rounded-2xl bg-white/90 px-2.5 py-1 text-xs font-semibold sm:bottom-3 sm:start-3 sm:px-3 sm:py-2 sm:text-sm text-ink shadow-sm">{nameOf(active)} <span className="tabular-nums text-info">{pose[active]}°</span></p>}
            {!playing && openView < 0.3 && <button type="button" className="absolute bottom-10 end-2 rounded-2xl bg-ink px-3 py-2 text-xs sm:bottom-3 sm:end-3 sm:text-sm font-semibold text-white" onClick={() => { setClose(null); setView({ name: /Abd$|trunkSide/.test(active) ? 'front' : side === 'l' && joint !== 'trunk' ? 'quarterLeft' : 'quarter' }) }}>Turn the view to drag this</button>}
          </div>

          <div className="flex flex-col gap-3 rounded-3xl bg-paper p-3">
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-primary shrink-0" onClick={() => setPlaying((p) => !p)} data-play>{playing ? <Pause aria-hidden /> : <Play aria-hidden />} {playing ? 'Pause' : 'Play'}</button>
              <input ref={scrub} type="range" className="mq-range min-w-0 flex-1 max-sm:order-last max-sm:basis-full" min="0" max={times.total} step="0.01" defaultValue="0" aria-label="Time in the movement"
                onChange={(e) => { setPlaying(false); paint(Number(e.target.value)); const p = poseAt(motion, clock.current); requestAnimationFrame(() => api.current?.show(p)) }} />
              <span ref={readout} className="w-24 text-end max-sm:me-auto text-sm font-semibold tabular-nums text-ink" />
              <button type="button" className={chip(slow)} aria-pressed={slow} onClick={() => setSlow((x) => !x)}>Half speed</button>
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Positions">
              {motion.keys.map((_, i) => <button key={i} type="button" className={chip(i === at)} aria-pressed={i === at} onClick={() => pickKey(i)}>{keyName(i)}</button>)}
              <button type="button" className={`${chip(false)} inline-flex items-center gap-1 disabled:opacity-40`} disabled={motion.keys.length >= MAX_FRAMES}
                onClick={() => { const i = Math.min(at, motion.keys.length - 2), mid = (times.at[i].leave + times.at[i + 1].reach) / 2, add = insertAt(motion, clock.current) ?? insertAt(motion, mid); if (add) { set(add.motion); setSel(add.index) } else say('There is too little time between these positions for another one.') }}><Plus aria-hidden className="h-4 w-4" /> Position in between</button>
              {motion.keys.length > 2 && <button type="button" className="btn-ghost text-sm" onClick={() => { set(removeKey(motion, at)); setSel(Math.max(0, at - 1)) }}><Trash2 aria-hidden /> Remove {keyName(at).toLowerCase()}</button>}
            </div>
            <More label="Time and pauses" className="px-1">
            <div className="grid gap-2 sm:grid-cols-2 sm:gap-x-6">
              {at > 0 ? <Seconds label="Time to get here" min="0.3" max="20" value={motion.keys[at].move} onSet={(v) => set(setTime(motion, at, 'move', v))} /> : <Seconds label="Time to come back" min="0.3" max="20" value={motion.back} onSet={(v) => set(setTime(motion, 0, 'back', v))} />}
              <Seconds label="Pause here" min="0" max="60" value={motion.keys[at].hold} onSet={(v) => set(setTime(motion, at, 'hold', v))} />
            </div>
            </More>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-3xl bg-paper p-4" aria-label="Joint">
            <div className="flex items-center justify-between gap-2">
              <h5 className="font-semibold text-ink">{keyName(at)} position</h5>
              <div className="flex gap-1">
                <button type="button" className="btn-ghost" disabled={!past.length} aria-label="Undo" title="Undo" onClick={() => { setPlaying(false); act({ type: 'undo' }) }}><Undo2 aria-hidden /></button>
                <button type="button" className="btn-ghost" disabled={!future.length} aria-label="Redo" title="Redo" onClick={() => { setPlaying(false); act({ type: 'redo' }) }}><Redo2 aria-hidden /></button>
              </div>
            </div>
            {joint !== 'trunk' && <div className="flex gap-1.5" role="group" aria-label="Side">{[['r', 'Right'], ['l', 'Left']].map(([s, text]) => <button key={s} type="button" className={`${chip(side === s)} flex-1`} aria-pressed={side === s} onClick={() => pick(s + active.slice(1))}>{text}</button>)}</div>}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Joint">
              {Object.entries(JOINTS).map(([j, [name]]) => <button key={j} type="button" className={chip(joint === j)} aria-pressed={joint === j} onClick={() => pickJoint(j)}>{name}</button>)}
            </div>
            {JOINTS[joint][1].map(([k, label, back]) => { const key = joint === 'trunk' ? k : side + k; return <Row key={key} id={key} label={label} back={back} value={pose[key]} on={active === key} extra={EXTRA.includes(key)} onPick={() => active !== key && pick(key)} onSet={(v, fresh) => angle(key, v, fresh)} /> })}
            <More label="More tools">
            <div className="flex flex-wrap gap-2">
              {joint !== 'trunk' && <button type="button" className="btn-ghost text-sm" onClick={() => set(setPose(motion, at, copySide(pose, side)))}><Copy aria-hidden /> Copy {side === 'r' ? 'right to left' : 'left to right'}</button>}
              <button type="button" className="btn-ghost text-sm" onClick={() => { set(mirrorMotion(motion)); if (!active.startsWith('trunk')) setActive((side === 'r' ? 'l' : 'r') + active.slice(1)) }}><ArrowLeftRight aria-hidden /> Swap left and right</button>
              <button type="button" className="btn-ghost text-sm" onClick={() => set(setPose(motion, at, at ? motion.keys[0].pose : START))}><RotateCcw aria-hidden /> {at ? 'Same as start' : 'Reset position'}</button>
              <button type="button" className="btn-ghost text-sm" onClick={() => { set(newMotion()); setSel(1) }}><Trash2 aria-hidden /> Clear all</button>
            </div>
            </More>
            <p className="text-xs text-muted">The limits are what this figure can show. They are not clinical limits.</p>
          </section>

          <section className="flex flex-col gap-2 rounded-3xl bg-paper p-4 text-sm" aria-live="polite" data-follow>
            <h5 className="font-semibold text-ink">What the camera can measure</h5>
            {found ? <p className="text-body"><span className="font-semibold text-accent">{found.side === 'left' ? 'Left' : 'Right'} {MOVES[found.movement]}</span>, from {found.startAngle}° to {found.endAngle}°.</p> : <p className="text-body">Nothing yet. Move one joint by at least 10° between start and peak.</p>}
            {withIt.length + turnsToo.length > 0 && <p className="text-body" data-together>{turnsToo.length ? 'In turns, as one exercise with: ' : 'As one movement with: '}{[...withIt, ...turnsToo].map((m) => nameOf(m.key).toLowerCase()).join(', ')}.</p>}
          {shownOnly.length > 0 && <p className="text-muted">Shown on the body, not measured: {shownOnly.map((m) => `${nameOf(m.key).toLowerCase()} (${m.from}° to ${m.to}°)`).join(', ')}.</p>}
            {!bare && lost.turns.length > 0 && <p className="notice bg-amber-tint text-amber-ink" data-lost>A saved exercise keeps the positions and the timing, but not {[lost.turns.includes('trunkBend') && 'the bent back', lost.turns.some((k) => k !== 'trunkBend') && 'the turning movements'].filter(Boolean).join(' or ')}. Save a local draft to keep everything.</p>}
          </section>

          {!bare && <section className="flex flex-col gap-3 rounded-3xl bg-paper px-4 py-2" aria-label="Local drafts">
            <More label="Local drafts" hint={shelf.length > 0 ? `only in this browser · ${shelf.length}` : 'only in this browser'}>
            <div className="flex gap-2">
              <input className="field-sm min-w-0 flex-1" maxLength={80} placeholder="Name of the movement" aria-label="Name of the movement" value={motion.name} onChange={(e) => act({ type: 'set', motion: { ...motion, name: e.target.value }, join: true })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
              <button type="button" className="btn-secondary" data-save-draft onClick={() => { try { const id = saveDraft({ ...motion, name: motion.name.trim() || 'Untitled movement' }, draftId); setDraftId(id); setShelf(drafts()); say('Draft saved in this browser.') } catch { say('This browser did not allow saving.') } }}><Save aria-hidden /> Save draft</button>
            </div>
            {shelf.length > 0 && <ul className="flex flex-col gap-1.5" data-drafts>{shelf.map((d) => (
              <li key={d.id} className="flex items-center gap-2 rounded-2xl bg-white px-3 py-1.5 text-sm ring-1 ring-rule">
                <span className="min-w-0 flex-1 truncate font-medium text-ink" dir="auto">{d.motion.name || 'Untitled movement'}</span>
                <button type="button" className="btn-ghost text-sm" onClick={() => { load(d.motion); setDraftId(d.id) }}><FolderOpen aria-hidden /> Open</button>
                <button type="button" className="btn-ghost" aria-label={`Delete draft ${d.motion.name}`} onClick={() => { removeDraft(d.id); setShelf(drafts()); if (draftId === d.id) setDraftId(null) }}><Trash2 aria-hidden /></button>
              </li>))}</ul>}
            </More>
          </section>}
          {!bare && <p className="text-sm text-accent empty:hidden" role="status">{said}</p>}

        </div>
      </div>
    </div>
  )
}
