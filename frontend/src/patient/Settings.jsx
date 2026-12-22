// Settings.jsx — how the patient wants the app to speak and what it shows.
// Nothing here is visible to the physio.
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { LANGUAGES, loadLang, saveLang } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'
import Reminders, { Switch } from '../reminders/Reminders'
import { usePatient } from './context'
import { setSoundOn, soundOn } from './Routine'

export default function Settings() {
  const { t, tr, lang } = useLang()
  const c = t.care
  const { prefs, settings, setSettings, savePrefs } = usePatient()
  const { hash } = useLocation()
  const [goal, setGoal] = useState(prefs.goal)
  const [state, setState] = useState(null) // { ok, text }
  const [sound, setSound] = useState(soundOn)
  const [coach, setCoach] = useState(() => loadLang() ?? lang)
  const loaded = Boolean(settings)
  useEffect(() => { setGoal(prefs.goal) }, [prefs.goal])
  useEffect(() => { if (loaded && hash === '#reminders') document.getElementById('reminders')?.scrollIntoView() }, [loaded, hash])

  const save = async (patch) => {
    try { await savePrefs(patch); setState({ ok: true, text: c.settingsSaved }) } catch (e) { setState({ ok: false, text: tr(e.message) }) }
  }
  if (!settings) return <div className="skeleton h-40" aria-label={t.loading} />
  return (
    <div className="flex max-w-2xl flex-col gap-10">
      <section aria-labelledby="guide-set" className="flex flex-col gap-3">
        <h2 id="guide-set" className="section-title !mb-0">{c.navSettings}</h2>
        <p className="text-sm">{c.settingsPrivate}</p>
        <fieldset><legend className="font-semibold text-ink">{c.guideStyle}</legend>
          {['encouraging', 'minimal'].map((g) => (
            <label key={g} className="flex min-h-[2.75rem] cursor-pointer items-center gap-3"><input type="radio" name="guide" className="h-5 w-5 accent-accent" checked={prefs.guide === g} onChange={() => save({ guide: g })} />{c.guideStyles[g]}</label>
          ))}
        </fieldset>
        <Switch label={c.soundLabel} help={c.soundHelp} checked={sound} onChange={(v) => { setSound(v); setSoundOn(v) }} />
        <label className="field-label text-ink">{t.coachLanguage}
          <select className="field max-w-xs" value={coach} onChange={(e) => { setCoach(e.target.value); saveLang(e.target.value) }}>{Object.entries(LANGUAGES).map(([code, l]) => <option key={code} value={code} lang={code}>{l.name}</option>)}</select>
        </label>
        <Switch label={c.hideProgress} help={c.hideProgressHelp} checked={prefs.hideProgress} onChange={(v) => save({ hideProgress: v })} />
        <Switch label={c.hideCelebrations} checked={prefs.hideCelebrations} onChange={(v) => save({ hideCelebrations: v })} />
        <p className="text-sm text-muted">{c.motionNote}</p>
        <form onSubmit={(e) => { e.preventDefault(); save({ goal: goal.trim() }) }} className="flex flex-col gap-2">
          <label className="field-label text-ink">{c.goalLabel}<input className="field" maxLength={200} dir="auto" value={goal} placeholder={c.goalPlaceholder} onChange={(e) => setGoal(e.target.value)} /></label>
          <p className="text-sm">{c.goalHelp}</p>
          <button className="btn-secondary self-start" disabled={goal.trim() === prefs.goal}>{c.save}</button>
        </form>
        {state && <p role={state.ok ? 'status' : 'alert'} className={state.ok ? 'text-sm font-medium text-success' : 'alert-error'}>{state.text}</p>}
      </section>
      <Reminders settings={settings} onSettings={setSettings} />
    </div>
  )
}
