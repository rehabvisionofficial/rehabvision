// =============================================================================
// ExerciseDemo.jsx — the mannequin doing one exercise of a plan, over and over: on Today and
// before each exercise (care/ExerciseInfo.jsx), next to the camera while getting into position
// (ExerciseCoach), and where a physiotherapist chooses it (ProgramFields).
//   item    -> { exerciseId, side, rhythm?, startAngle, targetAngle, … } as in a plan
//   catalog -> for physio-made exercises (their recording); or entry = that exercise itself
//   editing -> the physiotherapist is still typing the angles
// The 3D code is only downloaded when a demonstration comes into view, and only runs while it is
// in view. It is a help next to the written instructions, never instead of them.
// =============================================================================

import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { exerciseName } from '../care/names'

const Player = lazy(() => import('./Player').catch(() => ({ default: Failed })))

export default function ExerciseDemo({ item, catalog, entry, editing = false, className = '' }) {
  const { t, lang } = useLang()
  const box = useRef(null), [near, setNear] = useState(false)
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '80px' })
    seen.observe(box.current)
    return () => seen.disconnect()
  }, [])
  const wait = <div className="skeleton aspect-[4/3] w-full sm:aspect-[16/10]" aria-hidden />
  return (
    <figure ref={box} className={`w-full print:hidden ${className}`}>
      {near ? <Suspense fallback={wait}><Player plan={item} entry={entry ?? catalog?.exercises?.find((e) => e.id === item.exerciseId)} name={exerciseName(item, { t, lang, catalog })} editing={editing} wait={wait} /></Suspense> : wait}
    </figure>
  )
}

export const Note = ({ children }) => <p className="flex items-start gap-2 rounded-2xl bg-paper px-4 py-3 text-sm text-muted"><Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> <span>{children}</span></p>
function Failed() {
  const { t } = useLang()
  return <Note>{t.care.figure.failed}</Note>
}
