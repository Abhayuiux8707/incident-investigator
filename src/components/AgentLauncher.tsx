import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Eye, MessageSquare, X } from 'lucide-react'
import type { Scenario } from '../engine'
import { AgentMark, Button, cx } from '../ui'

// Closed state of Terra: a floating mark that shows when it is working,
// counts what it has to tell you, and nudges with short, dismissible cards.
// Nothing here dims or blocks the workspace.
function useWide() {
  const q = '(min-width: 768px)'
  const [wide, setWide] = useState(() => window.matchMedia(q).matches)
  useEffect(() => { const m = window.matchMedia(q); const f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return wide
}

// Terra's short notes. On wide screens they rise out of the floating island; on phones out of the floating mark.
export function NudgeStack({ s, origin, tail }: { s: Scenario; origin: string; tail?: number }) {
  const n = s.nudge
  const quiet = !n?.actions.length
  // Informational nudges step back on their own; ones that ask for a decision stay.
  useEffect(() => {
    if (!n || !quiet) return
    const t = setTimeout(() => s.dismissNudge(), 7000)
    return () => clearTimeout(t)
  }, [n?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = s.panelOpen ? null : n
  return (
      <AnimatePresence mode="popLayout">
        {shown && n && (
          <motion.div key={n.id} layout
            // grows out of Terra's mark and folds back into it
            style={{ transformOrigin: origin }}
            initial={{ opacity: 0, scale: 0.3, y: 14, filter: 'blur(6px)', borderRadius: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)', borderRadius: 14 }}
            exit={{ opacity: 0, scale: 0.3, y: 14, filter: 'blur(6px)', borderRadius: 40 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            role="status" aria-live="polite"
            className={cx('agent-border pointer-events-auto relative w-[min(340px,calc(100vw-32px))] bg-popover p-4')}>
            {/* pointer back at the Ask Terra button it came from */}
            {tail !== undefined && <span aria-hidden className="absolute -bottom-[7px] size-3.5 rotate-45 rounded-[3px] border-r border-b border-border bg-popover" style={{ right: tail - 7 }} />}
            <div className="flex items-start justify-between gap-3">
              <div>
              <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-agent"><AgentMark size={14} />Terra</p>
              <p className={cx('pt-0.5 text-sm leading-snug font-semibold', n.tone === 'bad' && 'text-bad')}>{n.title}</p>
              </div>
              <div className="-mt-1 -mr-1.5 flex shrink-0 items-center">
                <Button size="sm" variant="ghost" className="size-7 p-0 text-muted-foreground" onClick={() => s.setPanelOpen(true)} aria-label="Open the conversation" title="Open the conversation"><MessageSquare className="size-3.5" /></Button>
                <Button size="sm" variant="ghost" className="size-7 p-0 text-muted-foreground" onClick={s.dismissNudge} aria-label="Dismiss" title="Dismiss"><X className="size-3.5" /></Button>
              </div>
            </div>
            {n.body && <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{n.body}</p>}
            {(n.actions.length > 0 || n.spot) && (
              <div className="mt-3.5 flex flex-wrap gap-2">
                {n.actions.map((a, i) => (
                  <Button key={a.id + (a.payload ?? '')} size="sm" variant={i === 0 ? 'primary' : 'secondary'} className="h-8 text-[13.5px]" onClick={() => s.act(a.id, a.payload)}>{a.label}</Button>
                ))}
                {n.spot && !n.actions.some(a => a.id === 'tour') && (
                  <Button size="sm" variant="ghost" className="h-8 text-[13.5px]" onClick={() => s.act('show', n.spot)}><Eye />Show me</Button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

  )
}

export function AgentLauncher({ s }: { s: Scenario }) {
  const n = s.nudge

  const wide = useWide()
  // Wide screens reach Terra from the floating island; only phones keep this floating mark.
  if (wide || s.panelOpen) return null
  const shown = s.panelOpen ? null : n
  const status = s.busy ? `${s.busy}…` : null

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      <NudgeStack s={s} origin="bottom right" />

      <div className="pointer-events-auto flex items-center gap-2.5">
        <AnimatePresence>
          {status && !shown && !s.panelOpen && (
            <motion.button initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} onClick={() => s.setPanelOpen(true)}
              className="relative overflow-hidden rounded-md border bg-popover px-3 py-1.5 text-[13px] text-ink2 shadow-float">
              <span className="shimmer absolute inset-0" />
              <span className="relative">{status}</span>
            </motion.button>
          )}
        </AnimatePresence>
        <button onClick={() => s.setPanelOpen(!s.panelOpen)} aria-expanded={s.panelOpen} aria-label={`${s.panelOpen ? 'Close' : 'Open'} Terra${s.unread ? `, ${s.unread} new` : ''}`}
          className={cx('group relative grid place-items-center rounded-[28%] transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', 'size-13 shadow-float')}>
          <AgentMark size={48} active={!!s.busy} />
          {s.unread > 0 && (
            <motion.span key={s.unread} initial={{ scale: 0.5 }} animate={{ scale: 1 }}
              className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[12px] font-semibold text-white ring-2 ring-background">
              {s.unread}
            </motion.span>
          )}
        </button>
      </div>
    </div>
  )
}
