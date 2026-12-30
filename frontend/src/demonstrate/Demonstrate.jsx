// =============================================================================
// Demonstrate.jsx — EXPERIMENTAL "Create by demonstration": show a movement about three times,
// check what was understood, correct it, save it as a reusable exercise. Local only: nothing is
// sent, nothing is assigned to a real patient. English only until the team decides about it.
// Steps: choose (this file) -> Capture.jsx -> analyze.js -> Review.jsx -> templates.js
// =============================================================================

import { useState } from 'react'
import { Camera, FolderOpen, PersonStanding, Play, Save, Trash2, UserRound } from 'lucide-react'
import BodyEditor from '../body/BodyEditor'
import { newMotion } from '../body/motion'
import Capture from './Capture'
import Review from './Review'
import { TRACKS } from './analyze'
import { SAMPLES } from './samples'
import { GOALS, PROFILES, removeTemplate, savePlan, saveTemplate, shelf, usePlan as planFor } from './templates'

const LABEL = { reps: 'Repetitions', sets: 'Sets', start: 'Start angle (°)', target: 'Target angle (°)', tolerance: 'Tolerance (±°)', rest: 'Rest between sets (s)', speed: 'Speed (% of the demonstration)' }

const trackedOf = (o) => (o?.movement ? { movement: o.movement, side: o.side } : null)

function Plan({ plan, tracked, onDone }) {
  const [p, setP] = useState(plan), who = PROFILES.find((x) => x.id === plan.patientId).name
  return (
    <section className="flex flex-col gap-4" data-plan={plan.patientId}>
      <h4 className="text-lg font-semibold text-ink">{p.name} for {who}</h4>
      <p className="notice">This is this patient's own copy. Changing it does not change the exercise or any other patient. The goals start empty: the therapist decides them.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Object.entries(GOALS).map(([k, [lo, hi]]) => <label key={k} className="field-label text-sm">{LABEL[k]}<input type="number" className="field-sm" min={lo} max={hi} placeholder="not set" value={p.goals[k] ?? ''} onChange={(e) => setP({ ...p, goals: { ...p.goals, [k]: e.target.value === '' ? null : Number(e.target.value) } })} /></label>)}</div>
      <BodyEditor bare tracked={tracked} motion={plan.motion} onMotion={(motion) => setP((x) => ({ ...x, motion }))} />
      <div className="flex gap-2"><button type="button" className="btn-primary" data-save-plan onClick={() => { savePlan(p); onDone() }}><Save aria-hidden /> Save for this patient</button><button type="button" className="btn-ghost" onClick={onDone}>Back</button></div>
    </section>
  )
}
function Edit({ template, onDone }) {
  const [t, setT] = useState(template), [ok, setOk] = useState(false)
  return (
    <section className="flex flex-col gap-4" data-edit>
      <label className="field-label">Name<input className="field" maxLength={80} value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></label>
      <BodyEditor bare tracked={trackedOf(template.observed)} motion={template.motion} onMotion={(motion) => { setT((x) => ({ ...x, motion, observed: { ...x.observed, parts: null } })); setOk(false) }} />
      <label className="flex items-center gap-3 text-sm font-medium text-ink"><input type="checkbox" className="h-5 w-5" checked={ok} onChange={(e) => setOk(e.target.checked)} data-reviewed /> I played the movement and checked it.</label>
      <div className="flex gap-2"><button type="button" className="btn-primary" disabled={!ok || !t.name.trim()} data-save-template onClick={() => { saveTemplate({ ...t, reviewed: ok }); onDone() }}><Save aria-hidden /> Save the exercise</button><button type="button" className="btn-ghost" onClick={onDone}>Back</button></div>
    </section>
  )
}

// onUse: the therapist makes it one of their own exercises, for patients (CustomExercisesPanel)
export default function Demonstrate({ onUse }) {
  const [step, setStep] = useState({ name: 'choose' }), [choice, setChoice] = useState(null), [pick, setPick] = useState('curl'), [all, setAll] = useState(() => shelf())
  const home = () => { setAll(shelf()); setStep({ name: 'choose' }) } // the recording is forgotten here
  if (step.name === 'capture') return <Capture source={step.source} choice={choice} onCancel={home} onDone={(frames) => setStep({ name: 'review', frames, source: step.source })} />
  if (step.name === 'review') return <Review frames={step.frames} choice={choice} onRetry={() => setStep({ name: 'capture', source: step.source })} onManual={() => setStep({ name: 'manual' })} onSave={(t) => { saveTemplate(t); home() }} />
  if (step.name === 'manual') return <Edit template={{ name: 'Custom Exercise 01', motion: { ...newMotion(), name: 'Custom Exercise 01' }, observed: {} }} onDone={home} />
  if (step.name === 'edit') return <Edit template={step.template} onDone={home} />
  if (step.name === 'plan') return <Plan plan={step.plan} tracked={trackedOf(all.templates.find((t) => t.id === step.plan.templateId)?.observed)} onDone={home} />
  return (
    <div className="flex flex-col gap-6" data-demonstrate>
      <p className="notice"><span><strong>Experiment.</strong> Show a movement about three times and get an exercise you can check and change. It has only been tried with made-up recordings so far, not with a real camera.</span></p>
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="panel flex flex-col gap-4"><h3 className="text-lg font-semibold text-ink">Show a movement</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field-label">Joint<select className="field" value={choice?.movement ?? ''} onChange={(e) => setChoice(e.target.value ? { movement: e.target.value, side: choice?.side ?? 'right' } : null)}><option value="">Find it for me</option>{Object.entries(TRACKS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></label>
            <label className="field-label">Side<select className="field" disabled={!choice} value={choice?.side ?? 'right'} onChange={(e) => setChoice({ ...choice, side: e.target.value })}><option value="right">Right</option><option value="left">Left</option></select></label>
          </div>
          <button type="button" className="btn-primary justify-center" onClick={() => setStep({ name: 'capture', source: { camera: true } })}><Camera aria-hidden /> With the camera</button>
          <button type="button" className="btn-secondary justify-center" onClick={() => setStep({ name: 'manual' })}><PersonStanding aria-hidden /> Without a recording, in the 3D editor</button>
        </div>
        <div className="panel flex flex-col gap-4"><h3 className="text-lg font-semibold text-ink">Try it without a camera</h3>
          <label className="field-label">Made-up recording<select className="field" value={pick} onChange={(e) => setPick(e.target.value)} data-sample>{Object.entries(SAMPLES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select></label>
          <button type="button" className="btn-primary justify-center" data-play-sample onClick={() => setStep({ name: 'capture', source: { sample: pick } })}><Play aria-hidden /> Use this sample</button>
        </div>
      </section>
      <section className="flex flex-col gap-3"><h3 className="text-lg font-semibold text-ink">Saved exercises <span className="text-sm font-normal text-muted">only in this browser</span></h3>
        {all.templates.length === 0 ? <p className="card border-dashed p-6 text-center text-muted">Nothing saved yet.</p> : <ul className="flex flex-col gap-3" data-templates>{all.templates.map((t) => (
          <li key={t.id} className="card flex flex-col gap-3 p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-semibold text-ink" dir="auto">{t.name}</h4>{t.observed?.movement && <p className="text-sm text-muted">Shown: {t.observed.choice === 'alternating' ? 'both sides in turns' : t.observed.both ? 'both sides' : t.observed.side}, {TRACKS[t.observed.movement]?.name.toLowerCase()}{t.observed.parts?.length > 1 ? ` (${t.observed.parts.length} joints as one movement)` : ''}, {t.observed.start}° to {t.observed.end}°, {t.observed.reps} repetition{t.observed.reps === 1 ? '' : 's'}</p>}</div>
            <div className="flex flex-wrap gap-2">{onUse && <button type="button" className="btn-primary" data-use onClick={() => onUse(t)}><UserRound aria-hidden /> Make it assignable</button>}<button type="button" className="btn-secondary" onClick={() => setStep({ name: 'edit', template: t })}><FolderOpen aria-hidden /> Open</button><button type="button" className="btn-ghost" aria-label={`Delete ${t.name}`} onClick={() => { if (window.confirm(`Delete "${t.name}" and its patient copies from this browser?`)) { removeTemplate(t.id); setAll(shelf()) } }}><Trash2 aria-hidden /></button></div></div>
            <div className="flex flex-wrap gap-2">{PROFILES.map((p) => { const own = all.plans.find((x) => x.templateId === t.id && x.patientId === p.id); return <button key={p.id} type="button" className="btn-ghost text-sm" onClick={() => setStep({ name: 'plan', plan: planFor(t.id, p.id) })}><UserRound aria-hidden /> {own ? 'Change for' : 'Use for'} {p.name}{own?.goals.reps ? `: ${own.goals.reps} repetitions` : ''}</button> })}</div></li>))}</ul>}
      </section>
    </div>
  )
}
