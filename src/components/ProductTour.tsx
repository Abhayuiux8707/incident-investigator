import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { AgentMark, Button } from '../ui'

// First-run guide for whoever opens the prototype (reviewers included).
// At each stop a soft glow is born around the part, Tera's cursor drifts over beside it,
// and Tera types a short line in its card. Nothing is dimmed or blurred. Click steps wait for the reader.
// Skipping (or finishing) sends Tera home: it folds back into Ask Tera on the island.

export type TourPage = 'mail' | 'app'
export type TourStep = {
  page: TourPage
  target: string
  text: string
  at: [number, number] // where the cursor rests, as a fraction of the target's box
  click?: boolean // wait for the reader to click the target
  delay?: number // let the reader look at the page first
  pad?: number // how far the glow sits outside the item (negative: inside, for rows that touch other things)
}

export const TOUR: TourStep[] = [
  { page: 'mail', target: 'mail-alert', delay: 800, click: true, pad: -2, at: [0.5, 0.78],
    text: 'Hi, I’m Tera. An alert just came in for Maya’s fraud model. Click it to open.' },
  { page: 'mail', target: 'open-incident', delay: 800, click: true, at: [0.92, 0.8],
    text: 'To know more about this incident, open it. It takes you to the model monitoring console.' },
  { page: 'app', target: 'impact', delay: 700, at: [0.62, 0.86],
    text: 'How bad it is: precision fell from 91.1% to 83.0%, so good customers are being flagged. Real fraud is still caught.' },
  { page: 'app', target: 'recommend', at: [0.34, 0.8],
    text: 'My recommended fix, how sure I am, and the result I expect. Nothing changes in production until you approve it.' },
  { page: 'app', target: 'sec-recognize', at: [0.3, 0.62],
    text: 'Recognize: what changed and when, on one timeline. Show details opens the evidence.' },
  { page: 'app', target: 'sec-reason', at: [0.3, 0.62],
    text: 'Reason: every possible cause, ranked by the evidence. If you disagree, I’ll check again.' },
  { page: 'app', target: 'sec-where-tera-looked', at: [0.3, 0.62],
    text: 'Every source I read, and any I couldn’t. A gap lowers my confidence, and I’ll say so.' },
  { page: 'app', target: 'stages', at: [0.96, 0.78],
    text: 'Fix options and Outcome open in turn, as you compare fixes, approve one and watch it work.' },
  { page: 'app', target: 'ask-tera', at: [0.5, 0.55],
    text: 'This is where I live. Ask questions, add what you know, or have me walk you through the evidence.' },
  { page: 'app', target: 'tools', at: [0.5, 0.11],
    text: 'Check my work: every query I ran, in a Jupyter notebook, a code editor and a SQL editor.' },
  { page: 'app', target: 'scenarios', at: [0.82, 0.55],
    text: 'Demo scenarios: try low confidence, conflicting evidence, no access, a wrong diagnosis or a planned change. Switch approaches, just below, opens the VS Code version.' },
  { page: 'app', target: 'help', at: [0.5, 0.75],
    text: 'That’s it. Explore on your own, and replay this guide from here any time.' },
]

// Where the cursor was, so it drifts on from there even when the page underneath changes.
let lastCursor: { x: number; y: number } | null = null
const CARD_W = 320
const still = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function findTarget(id: string) {
  return [...document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)].find(el => el.getClientRects().length > 0) ?? null
}

// Types a line out, the way Tera would say it.
function useTyped(text: string, start: boolean) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    if (!start) return
    if (still()) { setN(text.length); return }
    let i = 0
    const id = window.setInterval(() => { i += 1; setN(i); if (i >= text.length) clearInterval(id) }, 22)
    return () => clearInterval(id)
  }, [text, start])
  return [text.slice(0, n), n >= text.length] as const
}

// `home` is where Tera folds back to when the guide ends: Ask Tera in the console, Tera's activity-bar icon in VS Code.
export function ProductTour({ step, page, onStep, onEnd, steps = TOUR, home: homeTarget = 'ask-tera', homeArc = true }: { step: number | null; page: TourPage | 'opening'; onStep: (n: number) => void; onEnd: () => void; steps?: TourStep[]; home?: string; homeArc?: boolean }) {
  const cur = step === null ? null : steps[step]
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [settled, setSettled] = useState(false) // the target has stopped moving: the glow can be born
  const [travel, setTravel] = useState(false) // then the cursor sets off
  const [arrived, setArrived] = useState(false) // and once there, Tera starts typing
  // Heading back to Ask Tera: the card's box, and where it lands.
  const [home, setHome] = useState<{ from: DOMRect; x: number; y: number; arc: boolean } | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(140)

  // Pause, then follow the target every frame. It's "settled" once it has held still for a moment (after any scroll).
  useEffect(() => {
    setRect(null); setSettled(false); setTravel(false); setArrived(false)
    if (!cur || page !== cur.page) return
    let raf = 0, scrolled = false, missing = 0, lastMove = performance.now(), isSettled = false
    const t0 = window.setTimeout(() => {
      const loop = () => {
        const el = findTarget(cur.target)
        if (el) {
          missing = 0
          const r = el.getBoundingClientRect()
          if (!scrolled) {
            scrolled = true
            if (r.top < 72 || r.bottom > window.innerHeight - 140) el.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' })
          }
          setRect(p => {
            if (p && Math.abs(p.x - r.x) < 0.5 && Math.abs(p.y - r.y) < 0.5 && Math.abs(p.width - r.width) < 0.5 && Math.abs(p.height - r.height) < 0.5) return p
            lastMove = performance.now(); return r
          })
          if (!isSettled && performance.now() - lastMove > 150) { isSettled = true; setSettled(true) }
        } else if (++missing > 150) {
          // Not on screen at this size, or already past it: move on rather than stall.
          if (step! + 1 >= steps.length) onEnd(); else onStep(step! + 1)
          return
        }
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    }, cur.delay ?? 150)
    return () => { clearTimeout(t0); cancelAnimationFrame(raf) }
  }, [step, page]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!settled) return
    const a = window.setTimeout(() => setTravel(true), still() ? 0 : 150)
    const b = window.setTimeout(() => setArrived(true), still() ? 0 : 750)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [settled])

  // Clicking the glowing item moves the guide on.
  useEffect(() => {
    if (!cur?.click) return
    const on = (e: MouseEvent) => {
      const el = findTarget(cur.target)
      if (el && e.target instanceof Node && el.contains(e.target)) window.setTimeout(() => onStep(step! + 1), 0)
    }
    document.addEventListener('click', on, true)
    return () => document.removeEventListener('click', on, true)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  // Skip or finish: Tera folds back into Ask Tera (or the corner, where the island will be).
  const goHome = () => {
    if (home) return
    const card = cardRef.current?.getBoundingClientRect()
    if (!card || still()) { lastCursor = null; onEnd(); return }
    // Aim at Tera's mark inside the Ask Tera button; without the island, the bottom middle of the screen.
    const el = findTarget(homeTarget)
    const mark = el?.querySelector('svg')?.getBoundingClientRect() ?? el?.getBoundingClientRect()
    setHome({ from: card, arc: homeArc, ...(mark ? { x: mark.left + mark.width / 2, y: mark.top + mark.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight - 30 }) })
    window.setTimeout(() => { setHome(null); lastCursor = null; onEnd() }, 1500)
  }

  const last = step === steps.length - 1
  const next = () => (last ? goHome() : onStep(step! + 1))
  const [typed, done] = useTyped(cur?.text ?? '', arrived)

  useEffect(() => {
    if (step === null) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cur?.page === 'app') goHome()
      else if (e.key === 'ArrowRight' && !cur?.click && done) next()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => { if (cardRef.current) setCardH(cardRef.current.offsetHeight) })

  if (step === null || !cur) return null
  const here = !!rect && page === cur.page
  const vw = window.innerWidth, vh = window.innerHeight
  const tip = rect ? {
    x: Math.max(12, Math.min(vw - 12, rect.left + rect.width * cur.at[0])),
    y: Math.max(12, Math.min(vh - 12, rect.top + rect.height * cur.at[1])),
  } : null
  // The card hangs off the cursor, down and to the right, unless that runs off screen.
  const flipX = tip ? tip.x + 18 + CARD_W > vw - 12 : false
  const flipY = tip ? tip.y + 24 + cardH > vh - 12 : false
  const from = lastCursor ?? { x: vw * 0.62, y: vh * 0.55 }
  if (here && travel && tip) lastCursor = tip
  const drift = still() ? { duration: 0 } : { type: 'spring' as const, stiffness: 50, damping: 15, mass: 1 }
  const showCursor = here && travel && !!tip
  const pad = cur.pad ?? 6

  return (
    <div className="pointer-events-none fixed inset-0 z-[70]" aria-live="polite">
      {/* The glow is born where the item is, then stays with it. Nothing else on the page changes. */}
      <AnimatePresence>
        {here && settled && rect && !home && (
          <motion.div key={`glow-${step}`} className="absolute rounded-xl"
            style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
            initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: still() ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}>
            <motion.span className="absolute inset-0 rounded-xl"
              style={{ boxShadow: '0 0 0 1.5px color-mix(in oklab, var(--primary) 65%, transparent), 0 0 24px 4px color-mix(in oklab, var(--primary) 26%, transparent)' }}
              animate={still() ? undefined : { opacity: [0.6, 1, 0.6] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tera's cursor and card. */}
      <AnimatePresence>
        {showCursor && tip && !home && (
          <motion.div key="tera" className="absolute top-0 left-0 origin-top-left"
            initial={{ opacity: 0, x: from.x, y: from.y, scale: 1 }}
            animate={{ opacity: 1, x: tip.x, y: tip.y, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ ...drift, opacity: { duration: 0.3 } }}>
            {/* Soft, rounded pointer: no outline, just a white body with a blue glow. */}
            <svg width="22" height="24" viewBox="0 0 22 24" className="-mt-0.5 -ml-0.5 overflow-visible" aria-hidden
              style={{ filter: 'drop-shadow(0 0 1px color-mix(in oklab, var(--primary) 55%, transparent)) drop-shadow(0 3px 8px color-mix(in oklab, var(--primary) 40%, transparent))' }}>
              <path d="M3 2.6 5.2 19.4c.1.9 1.2 1.2 1.8.5l3.4-4 5.3-.8c.9-.1 1.2-1.2.5-1.8L4.6 1.7C3.9 1.2 2.9 1.7 3 2.6Z"
                fill="#fff" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
            </svg>
            <motion.div ref={cardRef} role="dialog" aria-label={`Tera’s guide, step ${step + 1} of ${steps.length}`}
              className="agent-border pointer-events-auto absolute rounded-[14px] bg-popover p-4 text-foreground"
              style={{ width: CARD_W, ...(flipX ? { right: 6 } : { left: 12 }), ...(flipY ? { bottom: 10 } : { top: 14 }) }}
              initial={{ opacity: 0, scale: 0.94, filter: 'blur(4px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              transition={{ duration: 0.3, delay: still() ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}>
              <div className="flex items-center gap-2">
                <AgentMark size={20} live active={arrived && !done} />
                <span className="text-[13px] font-medium text-agent">Tera</span>
                <span className="ml-auto text-[12px] text-muted-foreground tabular-nums">{step + 1} of {steps.length}</span>
              </div>
              <p className="mt-2 text-[14px] leading-relaxed" aria-hidden>
                {typed}{arrived && !done && <span className="ml-px inline-block h-[1.05em] w-[2px] translate-y-[2px] animate-pulse bg-primary" />}
              </p>
              <p className="sr-only">{cur.text}</p>
              {/* In Gmail the guide only says what to open; skipping starts in the console. */}
              {cur.page === 'app' && <div className="mt-3.5 flex items-center justify-between gap-3">
                <Button size="sm" variant="secondary" className="h-8 text-[13.5px]" onClick={goHome}>Skip tutorial</Button>
                {!cur.click && <Button size="sm" variant="primary" className="h-8 text-[13.5px]" onClick={next} disabled={!done}>
                      {last ? 'Done' : 'Next'}{!last && <ArrowRight />}
                    </Button>}
              </div>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Going home: the card squeezes into a round Tera orb, then arcs down into Ask Tera and lands with a little bounce. */}
      {home && <HomeOrb {...home} />}
    </div>
  )
}

function HomeOrb({ from, x, y, arc }: { from: DOMRect; x: number; y: number; arc: boolean }) {
  const D = 52
  const cx = from.left + from.width / 2, cy = from.top + from.height / 2
  // Down to the island: a thrown arc, up a little first. Anywhere else (VS Code's activity bar): one straight glide.
  const midX = cx + (x - cx) * 0.45, midY = arc ? Math.min(cy, y) - 70 : cy + (y - cy) * 0.45
  return (
    <>
      <motion.div className="agent-border absolute top-0 left-0 grid place-items-center overflow-hidden bg-popover"
        initial={{ x: from.left, y: from.top, width: from.width, height: from.height, borderRadius: 14 }}
        animate={{
          x: [from.left, cx - D / 2 - 4, cx - D / 2, midX - D / 2, x - D / 2],
          y: [from.top, cy - D / 2 + 4, cy - D / 2, midY - D / 2, y - D / 2],
          width: [from.width, D + 8, D, D, D],
          height: [from.height, D - 6, D, D, D],
          borderRadius: [14, 40, 40, 40, 40],
          scale: [1, 1, 1, 0.95, 0.38],
          opacity: [1, 1, 1, 1, 0],
        }}
        transition={{ duration: 1.15, times: [0, 0.26, 0.38, 0.68, 1], ease: arc ? ['easeIn', 'easeOut', 'easeOut', 'easeIn'] : ['easeIn', 'easeOut', 'easeIn', 'easeOut'] }}>
        <motion.span initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.22, type: 'spring', stiffness: 400, damping: 14 }}>
          <AgentMark size={26} live active />
        </motion.span>
      </motion.div>
      {/* the landing: a soft ripple out of Ask Tera */}
      <motion.span className="absolute size-10 rounded-full border-2 border-primary"
        style={{ left: x - 20, top: y - 20 }}
        initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: [0.3, 1.8], opacity: [0.7, 0] }}
        transition={{ delay: 1.08, duration: 0.5, ease: 'easeOut' }} />
    </>
  )
}
