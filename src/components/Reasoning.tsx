import { type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, Clock3, Loader2 } from 'lucide-react'
import { OPTIONS } from '../data'
import type { Scenario } from '../engine'
import { DriftBars } from './charts'
import { Button, Card, CardHeader, Pill, cx } from '../ui'

// ------------------------------------------------------------------ section header (Recognize / Reason / Recommend)
export function Section({ n, title, sub, state, children }: { n: string; title: string; sub: string; state: 'waiting' | 'working' | 'done' | 'blocked'; children: ReactNode }) {
  const pill = {
    waiting: null,
    working: <Pill tone="agent"><Loader2 className="animate-spin" />Working</Pill>,
    done: null,
    blocked: <Pill tone="warn">Needs one more check</Pill>,
  }[state]
  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex items-end justify-between px-0.5 pt-2">
        <div className="flex items-start gap-3">
          <span className={cx('mt-px grid h-6 w-6 shrink-0 place-items-center rounded-md border font-mono text-[13px] font-medium', state === 'waiting' ? 'text-faint' : 'bg-card text-foreground')}>{n}</span>
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
            <p className="text-[13.5px] text-muted-foreground">{sub}</p>
          </div>
        </div>
        {pill}
      </div>
      <motion.div animate={{ opacity: state === 'waiting' ? 0.5 : 1 }} className="space-y-4">{children}</motion.div>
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
  return (
    <div data-spot="recommend">
      <Card className={cx('relative', s.revealed && !blocked && 'agent-border')}>
        <div className="relative flex flex-col gap-4 px-6 py-5 @3xl:flex-row @3xl:items-center @3xl:justify-between @3xl:gap-8">
          {!s.revealed ? (
            <p className="text-[14px] text-muted-foreground">The recommended action appears here once the assistant has ranked the causes.</p>
          ) : blocked ? (
            <>
              <div>
                <div className="flex items-center gap-2 text-[13.5px] font-medium text-warn"><Clock3 size={14} />Not recommending a fix yet</div>
                <p className="mt-1 max-w-[62ch] text-[15px] text-ink2">{s.variant === 'low' ? 'The assistant isn’t sure enough to suggest a production change. One more check would settle it.' : 'Two causes are equally likely. One check on the affected merchants tells them apart.'}</p>
              </div>
              <Button variant="primary" onClick={() => s.act(s.variant === 'low' ? 'retry' : 'segment')} disabled={!!s.busy}>
                {s.variant === 'low' ? 'Check pipeline logs again' : 'Check which merchants'}
              </Button>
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
                <Button variant="primary" onClick={() => s.act('options')} disabled={!!s.busy || s.stage !== 'findings'}>See fix options</Button>
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  )
}
