// =============================================================================
// DemoPatientView.jsx — the demo's "Patient view" tab: pick a sample patient and
// use the app as they do. These are the patient's real pages (PatientHome), signed
// in as the sample patient; demo/demoCare.js answers them. What is done here shows
// up on the physio's demo pages.
// =============================================================================

import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AuthContext, useAuth } from '../auth/authContext'
import PlanProvider from '../care/PlanProvider'
import PatientHome from '../pages/PatientHome'
import { useLang } from '../i18n/AppLanguage'

export default function DemoPatientView({ patients, onChoose }) {
  const auth = useAuth()
  const { t } = useLang()
  const [, setParams] = useSearchParams()
  const [id, setId] = useState(() => { onChoose(patients[0]?._id); return patients[0]?._id })
  const patient = patients.find((p) => p._id === id)
  const asPatient = useMemo(() => patient && {
    ...auth, setUser: () => {}, logout: () => {},
    user: { _id: patient._id, role: 'patient', name: patient.name, email: patient.email, emailVerified: true, physio: { name: auth.user.name, publicId: '' } },
  }, [auth, patient])
  if (!patient) return <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{t.care.noPatients}</p>
  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-2xl text-sm text-muted">{t.demoPatientViewIntro}</p>
      <label className="field-label max-w-xs">
        {t.demoChoosePatient}
        <select className="field" value={id} onChange={(e) => { onChoose(e.target.value); setId(e.target.value); setParams({}) }}>
          {patients.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
      </label>
      <div className="has-app-nav rounded-3xl bg-white p-3 ring-1 ring-rule sm:p-6">
        <AuthContext.Provider value={asPatient}><PlanProvider key={id}><PatientHome /></PlanProvider></AuthContext.Provider>
      </div>
    </div>
  )
}
