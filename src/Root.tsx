import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Code2 } from 'lucide-react'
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
  const [opening, setOpening] = useState(false)
  const [tour, setTour] = useState<number | null>(0)
  useEffect(() => { if (!inEditor) { document.title = 'Inbox (2) · Gmail'; document.documentElement.classList.remove('dark') } }, [inEditor])
  const restart = () => { setInEditor(false); setOpening(false); setTour(0) }
  if (inEditor) return <VSCodeApp onExit={onExit} onRestart={restart} />
  if (opening) return <EditorOpening />
  return (
    <>
      <MailScreen openLabel="Open in VS Code" onOpenIncident={() => {
        // A short hand-off screen, so it's clear the link is opening her editor.
        setTour(null); setOpening(true)
        window.setTimeout(() => { setOpening(false); setInEditor(true) }, 1400)
      }} />
      <ProductTour steps={MAIL_TOUR} step={tour} page="mail" onStep={n => setTour(n < MAIL_TOUR.length ? n : null)} onEnd={() => setTour(null)} />
    </>
  )
}

// The editor starting up: same rhythm as the console's opening screen, in the editor's own colours.
function EditorOpening() {
  useEffect(() => { document.title = 'Opening INC-2041 · Visual Studio Code' }, [])
  return (
    <div className="grid h-svh place-items-center bg-[#1f1f1f]" role="status" aria-live="polite">
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="flex flex-col items-center text-center">
        <Code2 className="size-11 text-[#3794ff]" strokeWidth={1.8} />
        <div className="mt-4 text-[17px] font-semibold text-[#e6e6e6]">VS Code · fraud-model</div>
        <p className="mt-1 text-[14px] text-[#9d9d9d]">Tera is opening INC-2041 next to your code</p>
        <div className="mt-6 h-1 w-48 overflow-hidden rounded-full bg-[#2b2b2b]">
          <motion.div className="h-full rounded-full bg-[#0078d4]" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 1.3, ease: [0.32, 0.72, 0, 1] }} />
        </div>
      </motion.div>
    </div>
  )
}
