import { ChevronLeft } from 'lucide-react'
import { OTHER_INCIDENTS } from '../data'
import { Button, Card, CardHeader, Pill } from '../ui'

// A closed incident, read-only: what went wrong, why, what was decided, and what changed after.
export function PastIncidentPage({ id, onBack }: { id: string; onBack: () => void }) {
  const i = OTHER_INCIDENTS.find(x => x.id === id)
  if (!i) return null
  const facts = [
    { k: i.metric.k, v: `${i.metric.from} → ${i.metric.to}`, sub: `${i.metric.after} after the fix` },
    { k: 'Time to resolve', v: i.duration, sub: `Closed ${i.when}` },
    { k: 'Assistant’s confidence', v: `${i.confidence}%`, sub: i.confidence < 60 ? 'Said it wasn’t sure' : 'In the final cause' },
    { k: 'Approved by', v: i.approvedBy, sub: 'Nothing changed before this' },
  ]
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2">
        <Button variant="ghost" size="sm" className="-ml-2 mt-0.5 size-8 p-0" onClick={onBack} aria-label="Back to incidents" title="Back to incidents"><ChevronLeft className="size-5" /></Button>
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight @3xl:text-2xl">{i.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{i.code} · <span className="font-mono">{i.model}</span> · {i.type}</span>
            <Pill tone={i.state.startsWith('Closed') ? 'neutral' : 'ok'}>{i.state}</Pill>
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @4xl:grid-cols-4">
        {facts.map(f => (
          <div key={f.k} className="min-w-0 rounded-lg bg-muted/60 px-4 py-3.5">
            <dt className="text-[13px] text-muted-foreground">{f.k}</dt>
            <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums">{f.v}</dd>
            <dd className="mt-0.5 text-[13px] text-muted-foreground">{f.sub}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="What happened" />
          <ol className="px-5 pb-5">
            {i.steps.map((st, n) => (
              <li key={n} className="relative flex gap-3.5 pb-5 last:pb-0">
                {n < i.steps.length - 1 && <span aria-hidden className="absolute top-5 bottom-0 left-[5px] w-px bg-border" />}
                <span aria-hidden className="mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-primary bg-background" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 text-[14px]"><span className="font-medium text-foreground">{st.t}</span><span className="text-[13px] text-muted-foreground">{st.at}</span></div>
                  <p className="mt-0.5 text-[14px] leading-relaxed text-ink2">{st.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Cause" subtitle={`${i.confidence}% sure`} />
            <div className="px-5 pb-5">
              <p className="text-[15px] leading-relaxed text-foreground">{i.cause}</p>
              <ul className="mt-3 space-y-2">
                {i.evidence.map((e, n) => (
                  <li key={n} className="text-[13.5px] leading-snug"><span className="text-muted-foreground">{e.source}: </span><span className="text-ink2">{e.finding}</span></li>
                ))}
              </ul>
            </div>
          </Card>
          <Card>
            <CardHeader title="Decision and outcome" />
            <dl className="space-y-3 px-5 pb-5 text-[14px]">
              <div><dt className="text-[13px] text-muted-foreground">Decision</dt><dd className="mt-0.5 text-foreground">{i.decision}</dd></div>
              <div><dt className="text-[13px] text-muted-foreground">Outcome</dt><dd className="mt-0.5 text-foreground">{i.outcome}</dd></div>
              <div><dt className="text-[13px] text-muted-foreground">Changed since</dt><dd className="mt-0.5 text-foreground">{i.followUp}</dd></div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  )
}
