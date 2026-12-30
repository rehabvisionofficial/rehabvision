// =============================================================================
// LoadProblem.jsx — shown when a page cannot be opened: its code did not arrive
// (the connection dropped, or a new version was published meanwhile), or it
// stopped with an error. Without this, React removes everything and leaves an
// empty white screen. "Try again" loads the page anew; nothing is sent anywhere.
// =============================================================================

import { Component } from 'react'
import { useLocation } from 'react-router'
import { RotateCcw, WifiOff } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'

// The same words as i18n/care (loadFailed, retry): kept here because that file may be what is missing
const TEXT = {
  en: ['This could not be loaded.', 'Try again'],
  fr: ['Le chargement a échoué.', 'Réessayer'],
  ar: ['تعذّر التحميل.', 'حاول مجدداً'],
  hyw: ['Կարելի չեղաւ բեռնել։', 'Կրկին փորձել'],
  es: ['No se pudo cargar.', 'Reintentar'],
  de: ['Das konnte nicht geladen werden.', 'Erneut versuchen'],
  it: ['Caricamento non riuscito.', 'Riprova'],
  tr: ['Bu yüklenemedi.', 'Tekrar dene'],
}

function Problem() {
  const { t, lang } = useLang()
  const [title, retry] = TEXT[lang] ?? TEXT.en
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center" data-load-problem>
      <WifiOff aria-hidden className="h-12 w-12 text-muted" />
      <div role="alert" className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        {!navigator.onLine && <p className="text-muted">{t.err.cantReach}</p>}
      </div>
      <button type="button" className="btn-primary btn-lg" onClick={() => window.location.reload()}><RotateCcw aria-hidden /> {retry}</button>
    </main>
  )
}

class Boundary extends Component {
  state = { failed: false, place: this.props.place }
  static getDerivedStateFromError() { return { failed: true } }
  // Another page may work: opening one tries again
  static getDerivedStateFromProps({ place }, state) { return place === state.place ? null : { failed: false, place } }
  render() { return this.state.failed ? <Problem /> : this.props.children }
}

export default function LoadProblem({ children }) {
  return <Boundary place={useLocation().pathname}>{children}</Boundary>
}
