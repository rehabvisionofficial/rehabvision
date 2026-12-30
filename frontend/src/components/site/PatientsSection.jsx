// PatientsSection.jsx — for patients: share RehabVision with a physiotherapist,
// or enter the invitation one already sent (goes through /join/<code> as usual).

import { useId, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useLang } from '../../i18n/AppLanguage'
import { useSite } from '../../i18n/site'
import ShareWithPhysio from './ShareWithPhysio'
import { cleanInvite } from './siteLogic'

export default function PatientsSection() {
  const { t } = useLang()
  const s = useSite().patients
  const navigate = useNavigate()
  const id = useId()
  const [code, setCode] = useState('')
  const [bad, setBad] = useState(false)

  const submit = (e) => {
    e.preventDefault()
    const clean = cleanInvite(code)
    if (clean) return navigate(`/join/${clean}`)
    setBad(true)
    document.getElementById(id).focus()
  }

  return (
    <section id="patients" className="site-section">
      <div className="site-wrap grid items-start gap-12 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 className="site-h2">{s.title}</h2>
          <p className="site-lead mt-4">{s.text}</p>
          <form onSubmit={submit} noValidate className="mt-10 border-t border-ink/20 pt-8">
            <h3 className="text-xl font-semibold">{s.invited}</h3>
            <p className="mt-1 text-muted">{s.inviteText}</p>
            <label htmlFor={id} className="mt-4 block text-sm font-semibold">{s.code}</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <input id={id} className="field w-auto min-w-0 flex-1 basis-48" dir="ltr" value={code} placeholder="K7QM-29XH" autoComplete="off" autoCapitalize="characters" spellCheck={false}
                onChange={(e) => { setCode(e.target.value); setBad(false) }} aria-invalid={bad} aria-describedby={bad ? `${id}e` : undefined} />
              <button className="btn-dark min-h-[3rem]">{s.go}</button>
            </div>
            {bad && <p id={`${id}e`} className="field-error mt-2">{s.codeError}</p>}
            <p className="mt-6 text-sm text-muted">{s.noInvite} <Link to="/register?role=patient" className="link inline-block py-1">{s.create}</Link></p>
            <p className="mt-2 text-sm text-muted">{t.wl.cardTitle} <Link to="/waitlist" className="link inline-block py-1">{t.wl.join}</Link></p>
          </form>
        </div>
        <ShareWithPhysio />
      </div>
    </section>
  )
}
