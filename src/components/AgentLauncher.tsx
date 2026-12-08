import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Eye, MessageSquare, X } from 'lucide-react'
import type { Scenario } from '../engine'
import { AgentMark, Button, cx } from '../ui'

// Closed state of the assistant: a floating mark that shows when it is working,
// counts what it has to tell you, and nudges with short, dismissible cards.
// Nothing here dims or blocks the workspace.
export function AgentLauncher({ s }: { s: Scenario }) {
  const n = s.nudge
  const quiet = !n?.actions.length

  // Informational nudges step back on their own; ones that ask for a decision stay.
  useEffect(() => {
    if (!n || !quiet) return
    const t = setTimeout(() => s.dismissNudge(), 7000)
    return () => clearTimeout(t)
  }, [n?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (s.panelOpen) return null
  const status = s.busy ? `${s.busy}…` : null

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6 flex flex-col items-end gap-3">
      <AnimatePresence mode="popLayout">
        {n && (
          <motion.div key={n.id} layout
            // grows out of the floating button (bottom-right) and folds back into it
            style={{ transformOrigin: 'bottom right' }}
            initial={{ opacity: 0, scale: 0.2, y: 40, x: 10, filter: 'blur(6px)', borderRadius: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0, x: 0, filter: 'blur(0px)', borderRadius: 14 }}
            exit={{ opacity: 0, scale: 0.2, y: 40, x: 10, filter: 'blur(6px)', borderRadius: 40 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            role="status" aria-live="polite"
            className="agent-border pointer-events-auto w-[min(340px,calc(100vw-32px))] bg-popover/85 p-4 backdrop-blur-xl backdrop-saturate-150">
            <div className="flex items-start justify-between gap-3">
              <p className={cx('pt-0.5 text-sm leading-snug font-semibold', n.tone === 'bad' && 'text-bad')}>{n.title}</p>
              <div className="-mt-1 -mr-1.5 flex shrink-0 items-center">
                <Button size="sm" variant="ghost" className="size-7 p-0 text-muted-foreground" onClick={() => s.setPanelOpen(true)} aria-label="Open the conversation" title="Open the conversation"><MessageSquare className="size-3.5" /></Button>
                <Button size="sm" variant="ghost" className="size-7 p-0 text-muted-foreground" onClick={s.dismissNudge} aria-label="Dismiss" title="Dismiss"><X className="size-3.5" /></Button>
              </div>
            </div>
            {n.body && <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{n.body}</p>}
            {(n.actions.length > 0 || n.spot) && (
              <div className="mt-3.5 flex flex-wrap gap-2">
                {n.actions.map((a, i) => (
                  <Button key={a.id + (a.payload ?? '')} size="sm" variant={i === 0 ? 'primary' : 'secondary'} className="h-8 text-[12.5px]" onClick={() => s.act(a.id, a.payload)}>{a.label}</Button>
                ))}
                {n.spot && !n.actions.some(a => a.id === 'tour') && (
                  <Button size="sm" variant="ghost" className="h-8 text-[12.5px]" onClick={() => s.act('show', n.spot)}><Eye />Show me</Button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-auto flex items-center gap-2.5">
        <AnimatePresence>
          {status && !n && (
            <motion.button initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} onClick={() => s.setPanelOpen(true)}
              className="relative overflow-hidden rounded-md border bg-popover px-3 py-1.5 text-[12px] text-ink2 shadow-float">
              <span className="shimmer absolute inset-0" />
              <span className="relative">{status}</span>
            </motion.button>
          )}
        </AnimatePresence>
        <button onClick={() => s.setPanelOpen(true)} aria-label={`Open assistant${s.unread ? `, ${s.unread} new` : ''}`}
          className="group relative grid h-13 w-13 place-items-center rounded-full shadow-float transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <AgentMark size={52} active={!!s.busy} />
          {s.unread > 0 && (
            <motion.span key={s.unread} initial={{ scale: 0.5 }} animate={{ scale: 1 }}
              className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[11px] font-semibold text-white ring-2 ring-background">
              {s.unread}
            </motion.span>
          )}
        </button>
      </div>
    </div>
  )
}
