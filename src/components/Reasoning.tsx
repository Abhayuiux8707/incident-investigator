import { type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, CheckCircle2, Clock3, Loader2, ShieldCheck } from 'lucide-react'
import { OPTIONS } from '../data'
import type { Scenario } from '../engine'
import { DriftBars } from './charts'
import { AgentMark, Button, Card, CardHeader, Pill, cx } from '../ui'

// ------------------------------------------------------------------ section header (Recognize / Reason / Recommend)
export function Section({ n, title, sub, state, children }: { n: string; title: string; sub: string; state: 'waiting' | 'working' | 'done' | 'blocked'; children: ReactNode }) {
  const pill = {
    waiting: <Pill>Waiting</Pill>,
    working: <Pill tone="agent"><Loader2 className="animate-spin" />Working</Pill>,
    done: <Pill tone="ok"><CheckCircle2 />Done</Pill>,
    blocked: <Pill tone="warn">Needs one more check</Pill>,
  }[state]
  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex items-end justify-between px-0.5 pt-2">
        <div className="flex items-center gap-3">
          <span className={cx('grid h-7 w-7 place-items-center rounded-md border font-mono text-[12px] font-medium', state === 'waiting' ? 'text-faint' : 'bg-card text-foreground')}>{n}</span>
          <div>
            <h2 className="text-[15.5px] font-semibold tracking-tight">{title}</h2>
            <p className="text-[12.5px] text-muted-foreground">{sub}</p>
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
  const opt = s.flags.round === 2 ? { title: 'Remove the hidden threshold setting', precision: 90.4 } : OPTIONS[0]
  return (
    <div data-spot="recommend">
      <Card className={cx('relative', s.revealed && !blocked && 'agent-border')}>
        <div className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-5 py-4">
          {!s.revealed ? (
            <p className="text-[13px] text-muted-foreground">A suggested next step appears once the causes are ranked.</p>
          ) : blocked ? (
            <>
              <div>
                <div className="flex items-center gap-2 text-[12.5px] font-medium text-warn"><Clock3 size={14} />Not recommending a fix yet</div>
                <p className="mt-1 max-w-[62ch] text-[13.5px] text-ink2">{s.variant === 'low' ? 'The assistant isn’t sure enough to suggest a production change. One more check would settle it.' : 'Two causes are equally likely. One check on the affected merchants tells them apart.'}</p>
              </div>
              <Button variant="primary" onClick={() => s.act(s.variant === 'low' ? 'retry' : 'segment')} disabled={!!s.busy}>
                {s.variant === 'low' ? 'Check pipeline logs again' : 'Check which merchants'}
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <AgentMark size={22} className="mt-0.5" />
                <div>
                  <div className="text-[12px] font-medium text-muted-foreground">Suggested next step</div>
                  <div className="mt-0.5 text-[16px] font-semibold">{opt.title}</div>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">Estimated precision <span className="font-semibold tabular-nums text-foreground">≈{opt.precision}%</span> within 2 hours · can be undone in one step</p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <span className="flex items-center gap-1 text-[12px] text-muted-foreground"><ShieldCheck size={13} />Needs your approval</span>
                <Button variant="primary" onClick={() => s.act('options')} disabled={!!s.busy || s.stage !== 'findings'}>See fix options</Button>
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  )
}
