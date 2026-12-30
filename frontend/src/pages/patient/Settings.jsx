// Settings.jsx — how the app looks and speaks for this patient, reminders, help, feedback.
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'react-hot-toast'
import { BellRing, ChevronRight } from 'lucide-react'
import { useLang } from '../../i18n/AppLanguage'
import { usePlan } from '../../care/planContext'
import { LANGUAGES, loadLang, saveLang } from '../../i18n/messages'
import { Choices } from '../../care/FeelForm'
import { Switch } from '../../care/Reminders'
import FeedbackPanel from '../../components/FeedbackPanel'
import HelpPanel from '../../components/HelpPanel'
import { More } from '../../components/More'

export default function Settings() {
  const { t, tr, lang } = useLang()
  const c = t.care
  const { plan, saveCare } = usePlan()
  const [coachLang, setCoachLang] = useState(() => loadLang() ?? lang)
  const [replied, setReplied] = useState(false) // the team answered: Feedback opens by itself
  const [asked, setAsked] = useState({ n: 0 }) // question passed on from the assistant; n: a new form each time
  const save = (change) => saveCare(change).catch((e) => toast.error(tr(e.message)))
  const care = plan?.care
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h2 className="section-title mb-0">{c.navSettings}</h2>
      <Link to="/?view=reminders" className="card card-hover flex items-center gap-4 p-5">
        <BellRing aria-hidden className="h-6 w-6 text-accent" /><span className="flex-1 text-lg font-semibold text-ink">{c.reminders}</span><ChevronRight aria-hidden className="h-5 w-5 text-muted rtl:-scale-x-100" />
      </Link>
      <section className="panel flex flex-col gap-5">
        <h3 className="text-xl font-semibold">{c.display}</h3>
        <label className="field-label max-w-xs text-ink">{c.coachVoice}
          <select className="field" value={coachLang} onChange={(e) => { setCoachLang(e.target.value); saveLang(e.target.value) }}>{Object.entries(LANGUAGES).map(([k, l]) => <option key={k} value={k} lang={k}>{l.name}</option>)}</select>
        </label>
        {care && (
          <>
            <Switch label={c.showProgress} on={!care.hideProgress} onChange={(v) => save({ hideProgress: !v })} />
            <Switch label={c.celebrations} on={!care.quiet} onChange={(v) => save({ quiet: !v })} />
            {!care.quiet && <Choices legend={c.toneLabel} name="tone" options={['minimal', 'encouraging'].map((k) => [k, c.tone[k]])} value={care.tone ?? 'encouraging'} onChange={(tone) => save({ tone })} />}
          </>
        )}
      </section>
      <More className="panel py-3 sm:py-4" label={t.helpTitle}><HelpPanel onTeam={(question) => setAsked(({ n }) => ({ n: n + 1, question }))} /></More>
      <More className="panel py-3 sm:py-4" label={t.fbTitle} open={replied || asked.n > 0}><FeedbackPanel key={asked.n} question={asked.question} onReplied={setReplied} /></More>
    </div>
  )
}
