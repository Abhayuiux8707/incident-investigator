import { useEffect, useState } from 'react'
import App from './App'
import { VSCodeApp } from './vscode/VSCodeApp'
import { MailScreen } from './components/Mail'
import { ProductTour, TOUR, type TourStep } from './components/ProductTour'
import { SAVE_KEY } from './engine'
import { Chooser } from './Chooser'

// Two surfaces for the same agent. The engine, data and scenarios are shared;
// only where Tera meets Maya changes. Every visit starts at the chooser; both approaches begin in Maya's inbox.
type Approach = 'choose' | 'console' | 'vscode'

export default function Root() {
  const [approach, setApproach] = useState<Approach>('choose')
  const go = (a: Approach) => {
    // Each approach starts fresh from the chooser.
    sessionStorage.removeItem('mm-app'); sessionStorage.removeItem(SAVE_KEY); sessionStorage.removeItem('mm-vscode')
    setApproach(a)
  }
  if (approach === 'console') return <App onExit={() => go('choose')} />
  if (approach === 'vscode') return <VSCodeEntry onExit={() => go('choose')} />
  return <Chooser onPick={go} />
}

// Approach 2 starts where approach 1 does: the alert email. Its button opens VS Code instead of the console.
const MAIL_TOUR: TourStep[] = [
  TOUR[0],
  { ...TOUR[1], text: 'Maya spends her day in VS Code, so the alert opens there: the incident in a tab, next to her code.' },
]
function VSCodeEntry({ onExit }: { onExit: () => void }) {
  const [inEditor, setInEditor] = useState(false)
  const [tour, setTour] = useState<number | null>(0)
  useEffect(() => { if (!inEditor) { document.title = 'Inbox (2) · Gmail'; document.documentElement.classList.remove('dark') } }, [inEditor])
  if (inEditor) return <VSCodeApp onExit={onExit} />
  return (
    <>
      <MailScreen openLabel="Open in VS Code" onOpenIncident={() => { setTour(null); setInEditor(true) }} />
      <ProductTour steps={MAIL_TOUR} step={tour} page="mail" onStep={n => setTour(n < MAIL_TOUR.length ? n : null)} onEnd={() => setTour(null)} />
    </>
  )
}
