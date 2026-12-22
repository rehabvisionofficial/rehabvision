// =============================================================================
// care/ — text for programs, the routine, reminders, messages, the review list and
// reports, one file per language (t.care.…), merged by ui.js. Counting words use
// plural.js, because "2 sessions" has up to six forms in some languages.
// en.js is the source. The other seven were translated by machine and still need a
// native speaker's check, safety texts first (IMPLEMENTATION_PROGRESS.md).
// =============================================================================

import en from './en.js'
import fr from './fr.js'
import ar from './ar.js'
import hyw from './hyw.js'
import es from './es.js'
import de from './de.js'
import it from './it.js'
import tr from './tr.js'

export const CARE = { en, fr, ar, hyw, es, de, it, tr }
