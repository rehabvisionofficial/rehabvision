// =============================================================================
// ExerciseInfo.jsx — how to do one assigned exercise: dose, when to stop, the
// physio's note, the steps, camera placement and their videos. Works without
// the camera, for the patient, the physio's preview and the printed program.
// =============================================================================

import { TriangleAlert } from 'lucide-react'
import { ResourceList } from '../components/ExerciseResources'
import { getStrings } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'
import { angles, dose } from '../program/format'

export function WhenToStop({ text }) {
  const { t } = useLang()
  return (
    <div className="flex items-start gap-2.5 rounded-2xl bg-danger-tint px-4 py-3 text-sm text-danger">
      <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0"><h4 className="font-semibold text-danger">{t.care.coach.whenToStop}</h4><p dir="auto" className="break-words">{text}</p></div>
    </div>
  )
}

export default function ExerciseInfo({ item, catalog, resources, print = false }) {
  const { t, lang } = useLang()
  const { howTo, ui } = getStrings(lang)
  const c = t.care
  const info = catalog?.exercises.find((e) => e.id === item.exerciseId)
  // translated instructions (i18n/patientText.js) if we have them, else the catalog's English.
  // Physio-made exercises: their own text, as it was when the plan was published.
  const translated = howTo[item.exerciseId]
  const own = item.instructions
  const custom = own ?? (info?.custom ? { lang: info.lang, setup: info.setup, steps: info.ideal_form, camera: info.measurement.preferred_camera_view, equipment: info.equipment, holdSeconds: info.hold_seconds } : null)
  const how = translated ?? (custom ? { setup: custom.setup, form: custom.steps, camera: custom.camera } : info && { setup: info.setup, form: info.ideal_form, camera: info.measurement.preferred_camera_view })
  const textLang = translated ? {} : custom ? { lang: custom.lang, dir: 'auto' } : { lang: 'en', dir: 'ltr' }
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="font-semibold text-ink">{dose(item, t)} · {angles(item, t)}{item.sets > 1 && item.restSeconds > 0 ? ` · ${c.restOf(item.restSeconds)}` : ''}</p>
      {item.note && <div className="rounded-2xl bg-info-tint px-4 py-3"><h4 className="font-semibold text-ink">{c.physioNote}</h4><p dir="auto" className="whitespace-pre-wrap break-words">{item.note}</p></div>}
      <WhenToStop text={item.stopCriteria} />
      {how && (
        <div {...textLang} className="text-start leading-relaxed">
          <h4 className="font-semibold text-ink" lang={lang} dir={t.dir}>{t.howToDoIt} {!translated && !custom && t.instructionsInEnglish}</h4>
          <p>{how.setup}</p>
          <ul className="my-2 list-disc space-y-1 ps-5 marker:text-accent">{how.form.map((line) => <li key={line}>{line}</li>)}</ul>
          {how.camera && <p className="text-muted">{ui.camera} {how.camera}</p>}
        </div>
      )}
      {custom?.equipment && <p>{t.cxEquipment}: <bdi lang={custom.lang}>{custom.equipment}</bdi></p>}
      {custom?.holdSeconds > 0 && <p>{t.cxHoldLine(custom.holdSeconds)}</p>}
      {!print && resources?.length > 0 && <div><h4 className="mb-2 font-semibold text-ink">{t.rsWatch}</h4><ResourceList resources={resources} /></div>}
    </div>
  )
}
