// =============================================================================
// names.js — the name to show for an exercise, everywhere (patient, clinic,
// reports, demo). Never shows an internal id.
//   1. a built-in exercise: its name in the app language
//   2. the name recorded with the result or program (kept after a rename or deletion)
//   3. the exercise list this person may see (the server already limited it)
//   4. "Custom exercise" / "Exercise unavailable"
// =============================================================================

import { getStrings } from '../i18n/messages.js'

// record: { exerciseId, name? | exerciseName? }
export function exerciseName(record, { lang, t, catalog }) {
  const id = record?.exerciseId ?? ''
  return getStrings(lang).exercises[id]
    ?? record?.exerciseName ?? record?.name
    ?? catalog?.exercises?.find((e) => e.id === id)?.name
    ?? (id.startsWith('custom:') ? t.care.customExercise : t.care.exerciseGone)
}

// How to do it: translated text for built-in exercises, else as the physio wrote it,
// with the language it is in (for lang="" and direction)
export function howTo(item, { lang, catalog }) {
  const own = getStrings(lang).howTo?.[item.exerciseId]
  if (own) return { ...own, lang: undefined }
  const e = catalog?.exercises?.find((x) => x.id === item.exerciseId)
  const steps = item.steps ?? e?.ideal_form
  if (!steps) return null
  return { setup: item.setup ?? e?.setup, form: steps, camera: item.camera ?? e?.measurement?.preferred_camera_view, lang: item.lang ?? e?.lang ?? 'en' }
}
