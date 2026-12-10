import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, ChevronDown, Clock3, Loader2 } from 'lucide-react'
import { OPTIONS } from '../data'
import type { Scenario } from '../engine'
import { DriftBars } from './charts'
import { Button, Card, CardHeader, EXPAND, Pill, cx } from '../ui'

// ------------------------------------------------------------------ collapsible section (Recognize / Reason / Where Tera looked)
// Collapsed, it shows only the few facts that matter; open it for the full evidence.
// It opens by itself when Tera points at something inside it.
export function Section({ n, icon, title, sub, state, summary, spots, s, children }: {
  n?: string; icon?: ReactNode; title: string; sub: string; state: 'waiting' | 'working' | 'done' | 'blocked'
  summary: ReactNode; spots: string[]; s: Scenario; children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const spot = s.spot?.id
  useEffect(() => { if (spot && spots.some(p => spot === p || (p.endsWith('*') && spot.startsWith(p.slice(0, -1))))) setOpen(true) }, [spot, s.spot?.n]) // eslint-disable-line react-hooks/exhaustive-deps
  const pill = {
    waiting: null,
    working: <Pill tone="agent"><Loader2 className="animate-spin" />Working</Pill>,
    done: null,
    blocked: <Pill tone="warn">Needs one more check</Pill>,
  }[state]
  const id = `sec-${title.replace(/\W+/g, '-').toLowerCase()}`
  return (
    // Collapsed, the whole card is one target and highlights as one; open, only the header does.
    <section data-tour={id} className={cx('overflow-hidden rounded-lg border bg-card shadow-xs transition-colors', !open && 'hover:bg-muted/40')} aria-label={title}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={id}
        className={cx('flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors', open && 'hover:bg-muted/40')}>
        <span className="flex min-w-0 items-start gap-3">
          <span className={cx('mt-px grid size-6 shrink-0 place-items-center rounded-md border text-[13px] font-medium [&_svg]:size-3.5', state === 'waiting' ? 'text-faint' : 'text-foreground')}>{n ?? icon}</span>
          <span className="min-w-0">
            <span className="block text-[16px] font-semibold tracking-tight">{title}</span>
            <span className="block text-[13.5px] text-muted-foreground">{sub}</span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-3">{pill}
          <span className="flex items-center gap-1 text-[13.5px] font-medium text-primary">{open ? 'Hide details' : 'Show details'}<ChevronDown className={cx('size-4 transition-transform duration-300', open && 'rotate-180')} /></span>
        </span>
      </button>
      <div id={id}>
        <AnimatePresence initial={false} mode="popLayout">
          {open ? (
            <motion.div key="full" {...EXPAND} className="overflow-hidden">
              <motion.div animate={{ opacity: state === 'waiting' ? 0.5 : 1 }} className="space-y-4 px-4 pb-4">{children}</motion.div>
            </motion.div>
          ) : (
            <motion.div key="sum" {...EXPAND} className="overflow-hidden">
              <div className="cursor-pointer px-5 pb-4 pl-14" onClick={() => setOpen(true)}>{summary}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}

// ------------------------------------------------------------------ Recognize: what changed in the data
export function DriftChart({ s }: { s: Scenario }) {
  const ready = s.sources.featureStore === 'done'
  return (
    <Card className="h-full flex flex-col">
      <CardHeader icon={<BarChart3 size={15} />} title="What changed in the data" subtitle="How far each of the model’s 42 inputs has moved since training, biggest first"
        right={!ready && <Pill tone="agent"><Loader2 className="animate-spin" />Comparing</Pill>} />
      <div className="flex min-h-[188px] flex-1 flex-col px-3 pb-4 sm:px-4" data-spot="drift">
        <DriftBars ready={ready} />
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ Recommend
export function RecommendCard({ s }: { s: Scenario }) {
  const blocked = (s.variant === 'low' || s.variant === 'conflict') && !s.flags.unblocked
  const top = [...s.causes].sort((a, b) => b.confidence - a.confidence)[0]
  const opt = s.flags.round === 2 ? { title: 'Remove the hidden threshold setting', precision: 90.4 } : OPTIONS[0]
  const planned = s.variant === 'intended' && s.flags.round === 1
  return (
    <div data-spot="recommend" data-tour="recommend">
      <Card className={cx('relative', s.revealed && !blocked && 'agent-border')}>
        <div className="relative flex flex-col gap-4 px-6 py-5 @3xl:flex-row @3xl:items-center @3xl:justify-between @3xl:gap-8">
          {!s.revealed ? (
            <p className="text-[14px] text-muted-foreground">The recommended action appears here once Tera has ranked the causes.</p>
          ) : blocked ? (
            <>
              <div>
                <div className="flex items-center gap-2 text-[13.5px] font-medium text-warn"><Clock3 size={14} />Not recommending a fix yet</div>
                <p className="mt-1 max-w-[62ch] text-[15px] text-ink2">{s.variant === 'low' ? 'Tera isn’t sure enough to suggest a production change. One more check would settle it.' : 'Two causes are equally likely. One check on the affected merchants tells them apart.'}</p>
              </div>
              <Button variant="primary" onClick={() => s.act(s.variant === 'low' ? 'retry' : 'segment')} disabled={!!s.busy}>
                {s.variant === 'low' ? 'Check pipeline logs again' : 'Check which merchants'}
              </Button>
            </>
          ) : planned ? (
            <>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-agent">Recommended action</div>
                <div className="mt-1 text-[20px] leading-snug font-semibold tracking-tight">No fix needed: this drop was planned</div>
                <p className="mt-1.5 text-[14px] text-muted-foreground">The pipeline update was a planned migration, approved in change <span className="text-ink2">CHG-3318</span> · {top?.confidence}% sure</p>
              </div>
              <div className="flex shrink-0 items-center gap-6 @3xl:border-l @3xl:pl-8">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[28px] leading-none font-semibold tracking-tight text-foreground tabular-nums">82–84%</span>
                    <span className="text-[14px] text-muted-foreground">planned</span>
                  </div>
                  <div className="mt-1.5 text-[13px] text-muted-foreground">Expected until v4.3 ships Wed · today 83.0%</div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <Button variant="primary" onClick={() => s.act('options')} disabled={!!s.busy || s.stage !== 'findings'}>See options</Button>
              </div>
            </>
          ) : (
            <>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-agent">Recommended action</div>
                <div className="mt-1 text-[20px] leading-snug font-semibold tracking-tight">{opt.title}</div>
                {top && <p className="mt-1.5 text-[14px] text-muted-foreground">Fixes the most likely cause: <span className="text-ink2">{top.title.charAt(0).toLowerCase() + top.title.slice(1)}</span> · {top.confidence}% sure</p>}
              </div>
              <div className="flex shrink-0 items-center gap-6 @3xl:border-l @3xl:pl-8">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[28px] leading-none font-semibold tracking-tight text-ok tabular-nums">≈{opt.precision}%</span>
                    <span className="text-[14px] text-muted-foreground tabular-nums">from 83.0%</span>
                  </div>
                  <div className="mt-1.5 text-[13px] text-muted-foreground">Expected precision within 2 hours · undo in one step</div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                {s.flags.round === 1 && !s.flags.expected && <Button onClick={() => s.act('expected')} disabled={!!s.busy || s.stage !== 'findings'}>This was expected</Button>}
                <Button variant="primary" onClick={() => s.act('options')} disabled={!!s.busy || s.stage !== 'findings'}>See fix options</Button>
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  )
}
