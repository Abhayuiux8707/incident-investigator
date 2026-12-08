import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import type { Scenario } from '../engine'
import { AgentMark, Button } from '../ui'

// The assistant points at the workspace. Everything except the section it is talking about
// is dimmed, and its note sits directly under that section, so the eye never has to travel.
// The page underneath stays usable. In a walkthrough Maya sets the pace: nothing moves on
// until she clicks Next.
const PAD = 8     // breathing room between the section and the lit window
const GAP = 14    // space between the lit window and the note
export function Spotlight({ s }: { s: Scenario }) {
  const [rect, setRect] = useState<DOMRect | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const cardH = useRef(160)
  const [, force] = useState(0)
  const id = s.spot?.id
  const step = s.spot?.step ? s.spot.step.split('/').map(Number) as [number, number] : null

  useEffect(() => {
    if (!id) { setRect(null); return }
    let scrolled = false
    const measure = () => {
      const el = document.querySelector(`[data-spot="${id}"]`) as HTMLElement | null
      if (!el) return
      if (!scrolled) {
        // Scroll so the section and its note are seen together, centred as a pair.
        const r = el.getBoundingClientRect()
        const pair = r.height + PAD * 2 + GAP + cardH.current
        el.style.scrollMarginTop = `${PAD + 16}px`
        el.style.scrollMarginBottom = `${PAD + GAP + cardH.current + 16}px`
        el.scrollIntoView({ behavior: 'smooth', block: pair < window.innerHeight - 40 ? 'center' : 'start' })
        scrolled = true
      }
      setRect(el.getBoundingClientRect())
    }
    // Poll on a timer (not animation frames) so it keeps tracking in background tabs too.
    const t = setTimeout(measure, 60)
    const iv = setInterval(measure, 50)
    window.addEventListener('scroll', measure, true)
    return () => { clearTimeout(t); clearInterval(iv); window.removeEventListener('scroll', measure, true) }
  }, [id, s.spot?.n])

  // Keyboard: → next, ← back, Esc ends.
  useEffect(() => {
    if (!s.spot) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (step && e.key === 'ArrowRight') { e.preventDefault(); s.tourNext() }
      else if (step && e.key === 'ArrowLeft') { e.preventDefault(); s.tourBack() }
      else if (e.key === 'Escape') s.clearSpot()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, s])

  // Measure the note's real height so it is always placed fully on screen.
  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return
    const ro = new ResizeObserver(() => { if (el.offsetHeight !== cardH.current) { cardH.current = el.offsetHeight; force(n => n + 1) } })
    ro.observe(el)
    return () => ro.disconnect()
  }, [s.spot?.n, rect !== null])

  if (!s.spot || !rect) return null

  const vw = window.innerWidth, vh = window.innerHeight
  const w = Math.min(400, vw - 24)
  const h = cardH.current
  // The lit window, clipped to the viewport so its edge is always visible.
  const win = {
    left: Math.max(rect.left - PAD, 4), top: Math.max(rect.top - PAD, 4),
    right: Math.min(rect.right + PAD, vw - 4), bottom: Math.min(rect.bottom + PAD, vh - 4),
  }
  const fitsBelow = win.bottom + GAP + h < vh - 8
  const fitsAbove = win.top - GAP - h > 8
  const place: 'below' | 'above' | 'inside' = fitsBelow ? 'below' : fitsAbove ? 'above' : 'inside'
  const left = Math.min(Math.max(win.left, 12), vw - w - 12)
  const top = place === 'below' ? win.bottom + GAP : place === 'above' ? win.top - GAP - h : vh - h - 20
  // A small notch on the note points back at the section it describes.
  const notchX = Math.min(Math.max(rect.left + 28 - left, 20), w - 28)
  const last = step ? step[0] === step[1] : false

  return (
    // Plain CSS entrance (no exit animation), so only one note ever exists at a time.
    <div key={s.spot.n} className="pointer-events-none fixed inset-0 z-30 animate-in fade-in-0 duration-300">
      {/* The dimmed page is the window's own shadow, so the lit area is a true cut-out. */}
      <div className="absolute rounded-xl ring-1 ring-white/25 transition-[left,top,width,height] duration-300 ease-out"
        style={{ left: win.left, top: win.top, width: win.right - win.left, height: win.bottom - win.top,
          boxShadow: '0 0 0 200vmax color-mix(in oklch, oklch(0.16 0.02 265) 62%, transparent)' }} />
      <div ref={cardRef}
        className={`pointer-events-auto absolute rounded-xl bg-popover p-4 text-popover-foreground shadow-float animate-in fade-in-0 duration-300 ${place === 'above' ? 'slide-in-from-bottom-1' : 'slide-in-from-top-1'}`}
        style={{ left, top, width: w }} role="dialog" aria-label={step ? `Walkthrough, step ${step[0]} of ${step[1]}` : 'Assistant note'} aria-live="polite">
        {place !== 'inside' && (
          <span aria-hidden className="absolute size-3 rotate-45 bg-popover"
            style={{ left: notchX, ...(place === 'below' ? { top: -6 } : { bottom: -6 }) }} />
        )}
        <div className="relative flex items-start gap-3">
          <AgentMark size={20} className="mt-0.5" />
          <p className="min-w-0 flex-1 text-[15px] leading-relaxed text-foreground">{s.spot.note}</p>
          <button onClick={() => s.clearSpot()} aria-label={step ? 'End walkthrough' : 'Dismiss'}
            className="-mr-1 -mt-1 shrink-0 rounded-sm p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground">
            <X size={14} />
          </button>
        </div>
        {step && (
          <div className="relative mt-3.5 flex items-center gap-3">
            <span className="text-[13px] tabular-nums text-muted-foreground">Step {step[0]} of {step[1]}</span>
            <div className="ml-auto flex items-center gap-1.5">
              {step[0] > 1 && <Button size="sm" variant="ghost" onClick={() => s.tourBack()}><ArrowLeft />Back</Button>}
              <Button size="sm" variant="primary" onClick={() => s.tourNext()} autoFocus>
                {last ? 'Done' : <>Next<ArrowRight /></>}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
