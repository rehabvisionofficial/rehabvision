// =============================================================================
// PatientHome.jsx — the patient's pages. The view is in the address (/?view=…), so
// links and the Back button work:
//   (none) Today · progress · messages · care · settings · reminders
// A routine takes over the page, without the navigation, until it is closed.
// =============================================================================

import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { usePlan } from '../care/planContext'
import Reminders from '../care/Reminders'
import Today from './patient/Today'
import Routine from './patient/Routine'
import Progress from './patient/Progress'
import Messages from './patient/Messages'
import CareTeam from './patient/CareTeam'
import Settings from './patient/Settings'
import PatientNav from './patient/PatientNav'

const VIEWS = { progress: Progress, messages: Messages, care: CareTeam, settings: Settings, reminders: Reminders }

export default function PatientHome() {
  const { plan } = usePlan()
  const [params] = useSearchParams()
  const [routine, setRoutine] = useState(null) // null | { start: exercise number or undefined }
  const view = params.get('view')
  if (routine && plan) return <Routine start={routine.start} onClose={() => setRoutine(null)} />
  const View = VIEWS[view]
  return (
    <>
      <PatientNav view={View ? view : 'today'} />
      {View ? <View /> : <Today onStart={(i) => setRoutine({ start: Number.isInteger(i) ? i : undefined })} />}
    </>
  )
}
