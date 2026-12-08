import { ArrowRight, ChevronRight } from 'lucide-react'
import { OTHER_INCIDENTS } from '../data'
import { stageLabel, type Scenario } from '../engine'
import { AgentMark, Card, CardHeader, Pill, cx, type Tone } from '../ui'

// ------------------------------------------------------------------ home: where Maya lands after signing in
// Alerts come first, ranked by how much they need her. The assistant has already started on the
// one that matters, so the row says what it is doing, not just that something is wrong.
type Watch = { model: string; title: string; detail: string; tone: Tone; level: string }
const WATCHING: Watch[] = [
  { model: 'credit-limit-v2', title: 'Responses a little slower since 07:00', detail: 'Still under the alert level. The assistant is keeping an eye on it.', tone: 'warn', level: 'Low' },
  { model: 'churn-v7', title: 'Labels arriving late from one vendor', detail: 'Precision will look lower until they arrive. No action needed yet.', tone: 'info', level: 'Info' },
]

export function HomePage({ s, onOpen, onPreview, onAllIncidents }: { s: Scenario; onOpen: () => void; onPreview: (id: string) => void; onAllIncidents: () => void }) {
  const open = s.stage !== 'resolved'
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight @3xl:text-2xl">Good morning, Maya</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {open ? '1 alert needs you. The assistant has already started on it.' : 'Nothing needs you right now. The last alert is resolved.'}
        </p>
      </div>

      <section aria-labelledby="alerts-h" className="space-y-3">
        <h2 id="alerts-h" className="text-[13px] font-medium text-muted-foreground">Alerts</h2>
        <Card className={cx('overflow-hidden', open && 'agent-border')}>
          <button onClick={onOpen} className="group flex w-full flex-col gap-4 px-5 py-4 text-left transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 @3xl:flex-row @3xl:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                {open
                  ? <span className="flex items-center gap-1.5 font-medium text-bad"><span className="size-1.5 rounded-full bg-bad pulse-dot" />High impact</span>
                  : <Pill tone="ok">Resolved</Pill>}
                <span className="text-muted-foreground">INC-2041 · fraud-score-v4.2 · Mon 08:31</span>
              </div>
              <div className="mt-1 text-[15px] font-semibold text-foreground">Fraud model precision dropped</div>
              <p className="mt-0.5 text-[13px] text-ink2">Precision is 83.0%, normally 91.1%. About 1,900 good transactions a day are being flagged as fraud.</p>
            </div>
            <div className="flex shrink-0 items-center justify-between gap-4 @3xl:justify-end">
              <span className="flex items-center gap-2 text-[12.5px] text-muted-foreground"><AgentMark size={16} />{stageLabel(s)}</span>
              <span className="flex items-center gap-1 text-[13px] font-medium text-primary">Open<ArrowRight size={14} className="transition group-hover:translate-x-0.5" /></span>
            </div>
          </button>
          <ul className="divide-y border-t">
            {WATCHING.map(w => (
              <li key={w.model} className="flex flex-col gap-1 px-5 py-3 @3xl:flex-row @3xl:items-center @3xl:gap-4">
                <div className="flex w-[180px] shrink-0 items-center gap-2 text-[12px]"><Pill tone={w.tone}>{w.level}</Pill><span className="truncate text-muted-foreground">{w.model}</span></div>
                <div className="min-w-0 flex-1 text-[13px]"><span className="text-foreground">{w.title}</span><span className="text-muted-foreground"> · {w.detail}</span></div>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section aria-labelledby="recent-h" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="recent-h" className="text-[13px] font-medium text-muted-foreground">Recent incidents</h2>
          <button onClick={onAllIncidents} className="flex items-center gap-0.5 text-[12.5px] font-medium text-primary hover:underline">All incidents<ChevronRight size={14} /></button>
        </div>
        <Card><IncidentRows onPreview={onPreview} /></Card>
      </section>
    </div>
  )
}

const ROW = 'grid w-full grid-cols-1 gap-1 px-5 py-3 text-left transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 @3xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_72px] @3xl:items-center @3xl:gap-4'

function IncidentRows({ onPreview }: { onPreview: (id: string) => void }) {
  return (
    <ul className="divide-y">
      {OTHER_INCIDENTS.map(i => (
        <li key={i.id}>
          <button onClick={() => onPreview(i.id)} className={ROW}>
            <span className="min-w-0"><span className="block text-[13px] text-foreground">{i.title}</span><span className="text-[12px] text-muted-foreground">{i.model}</span></span>
            <span className="text-[12.5px] text-ink2">{i.type}</span>
            <span className="text-[12.5px] text-muted-foreground">{i.state}</span>
            <span className="text-[12.5px] text-muted-foreground @3xl:text-right">{i.when}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

// ------------------------------------------------------------------ incidents: every incident, newest first
export function IncidentsPage({ s, onOpen, onPreview }: { s: Scenario; onOpen: () => void; onPreview: (id: string) => void }) {
  const open = s.stage !== 'resolved'
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight @3xl:text-2xl">Incidents</h1>
        <p className="mt-1 text-sm text-muted-foreground">Every incident on Card fraud · Production, newest first.</p>
      </div>
      <Card>
        <CardHeader title={open ? 'Open' : 'Latest'} />
        <button onClick={onOpen} className={cx(ROW, 'border-t')}>
          <span className="min-w-0"><span className="block text-[13px] font-medium text-foreground">Fraud model precision dropped</span><span className="text-[12px] text-muted-foreground">INC-2041 · fraud-score-v4.2</span></span>
          <span className="text-[12.5px] text-ink2">Data pipeline</span>
          <span className={cx('text-[12.5px]', open ? 'text-bad' : 'text-ok')}>{stageLabel(s)}</span>
          <span className="text-[12.5px] text-muted-foreground @3xl:text-right">Today</span>
        </button>
      </Card>
      <Card>
        <CardHeader title="Earlier" />
        <div className="border-t"><IncidentRows onPreview={onPreview} /></div>
      </Card>
    </div>
  )
}
