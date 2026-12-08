import type { ReactNode } from 'react'
import { ArrowRight, Bell, Boxes, ChevronRight, Gauge } from 'lucide-react'
import { OTHER_INCIDENTS } from '../data'
import { stageLabel, type Scenario } from '../engine'
import { AgentMark, Button, Card, CardHeader, Pill, cx, type Tone } from '../ui'

// ------------------------------------------------------------------ home: where Maya lands after signing in
// Alerts come first, ranked by how much they need her. The assistant has already started on the
// one that matters, so the row says what it is doing, not just that something is wrong.
type Watch = { model: string; title: string; detail: string; tone: Tone; level: string }
const WATCHING: Watch[] = [
  { model: 'credit-limit-v2', title: 'Responses a little slower since 07:00', detail: 'Still under the alert level. The assistant is keeping an eye on it.', tone: 'warn', level: 'Low' },
  { model: 'churn-v7', title: 'Labels arriving late from one vendor', detail: 'Precision will look lower until they arrive. No action needed yet.', tone: 'info', level: 'Info' },
]

type Go = (p: 'models' | 'monitoring' | 'incidents') => void

function Resource({ icon, label, value, desc, tag, primary, secondary }: { icon: ReactNode; label: string; value: ReactNode; desc: string; tag?: ReactNode; primary: [string, () => void]; secondary?: [string, () => void] }) {
  return (
    <Card className="flex flex-col">
      <div className="flex-1 px-5 pt-5 pb-4">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary [&>svg]:size-6">{icon}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] leading-5 font-medium text-ink2">{label}</div>
            <div className="flex items-center gap-2"><span className="text-[24px] leading-7 font-semibold tracking-tight text-foreground tabular-nums">{value}</span>{tag}</div>
          </div>
        </div>
        <p className="mt-3 text-[14px] text-muted-foreground">{desc}</p>
      </div>
      <div className="flex items-center gap-2 border-t px-5 py-3">
        <Button size="sm" onClick={primary[1]}>{primary[0]}<ArrowRight /></Button>
        {secondary && <Button size="sm" variant="ghost" onClick={secondary[1]}>{secondary[0]}</Button>}
      </div>
    </Card>
  )
}

export function HomePage({ s, onOpen, onPreview, onAllIncidents, onPage }: { s: Scenario; onOpen: () => void; onPreview: (id: string) => void; onAllIncidents: () => void; onPage: Go }) {
  const open = s.stage !== 'resolved'
  const failing = open ? 2 : 0
  return (
    <div className="space-y-8">
      <h1 className="text-[22px] font-semibold tracking-tight @3xl:text-2xl">Overview</h1>

      <section aria-labelledby="alerts-h" className="space-y-3">
        <h2 id="alerts-h" className="text-[17px] font-semibold tracking-tight">Needs attention</h2>
        <Card className={cx('overflow-hidden', open && 'agent-border')}>
          <button onClick={onOpen} className="group flex w-full flex-col gap-5 px-6 py-5 text-left transition hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 @3xl:flex-row @3xl:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-[17px] font-semibold tracking-tight text-foreground">Fraud model precision dropped</h3>
                {open ? <Pill tone="bad">High impact</Pill> : <Pill tone="ok">Resolved</Pill>}
              </div>
              <p className="mt-2 text-[15px] text-ink2">About 1,900 good transactions a day are flagged as fraud</p>
              <p className="mt-1.5 text-[13px] text-muted-foreground">INC-2041 · fraud-score-v4.2 · Mon 08:31</p>
            </div>
            <div className="flex shrink-0 items-center justify-between gap-5 border-t pt-4 @3xl:justify-end @3xl:border-t-0 @3xl:border-l @3xl:pt-0 @3xl:pl-6">
              <span className="flex items-center gap-2.5">
                <AgentMark size={18} />
                <span className="leading-tight"><span className="block text-[12.5px] text-muted-foreground">Assistant</span><span className="block text-[14px] font-medium text-foreground">{stageLabel(s)}</span></span>
              </span>
              <span className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-[14px] font-medium text-primary-foreground shadow-xs transition group-hover:bg-primary/90">Open incident<ChevronRight size={14} className="transition group-hover:translate-x-0.5" /></span>
            </div>
          </button>
          <ul className="divide-y border-t bg-muted/40 px-6 py-1">
            {WATCHING.map(w => (
              <li key={w.model} className="flex flex-col gap-1 py-3 @3xl:flex-row @3xl:items-center @3xl:gap-4">
                <div className="flex w-[180px] shrink-0 items-center gap-2 text-[13px]"><Pill tone={w.tone}>{w.level}</Pill><span className="truncate text-muted-foreground">{w.model}</span></div>
                <div className="min-w-0 flex-1 text-[14px]"><span className="text-foreground">{w.title}</span><span className="text-muted-foreground"> · {w.detail}</span></div>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section aria-labelledby="res-h" className="space-y-3">
        <h2 id="res-h" className="text-[17px] font-semibold tracking-tight">Card fraud · Production</h2>
        <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-3">
          <Resource icon={<Boxes size={20} />} label="Models" value="5" desc="Scoring live traffic in this workspace." tag={open && <Pill tone="bad">1 affected</Pill>} primary={['View models', () => onPage('models')]} />
          <Resource icon={<Gauge size={20} />} label="Checks" value="8" desc="Scheduled checks that run inside Teradata." tag={failing > 0 ? <Pill tone="bad">{failing} failing</Pill> : <Pill tone="ok">All passing</Pill>} primary={['View checks', () => onPage('monitoring')]} />
          <Resource icon={<Bell size={20} />} label="Open incidents" value={open ? '1' : '0'} desc={open ? 'The assistant is investigating with you.' : 'The last incident is resolved.'} tag={open && <Pill tone="bad">High impact</Pill>} primary={['View incidents', () => onPage('incidents')]} />
        </div>
      </section>

      <section aria-labelledby="recent-h" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="recent-h" className="text-[17px] font-semibold tracking-tight">Recent incidents</h2>
          <button onClick={onAllIncidents} className="flex items-center gap-0.5 text-[13.5px] font-medium text-primary hover:underline">All incidents<ChevronRight size={14} /></button>
        </div>
        <Card><IncidentRows onPreview={onPreview} /></Card>
      </section>
    </div>
  )
}

const ROW = 'grid w-full grid-cols-1 gap-1 px-5 py-3.5 text-left transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 @3xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_72px] @3xl:items-center @3xl:gap-4'

function IncidentRows({ onPreview }: { onPreview: (id: string) => void }) {
  return (
    <ul className="divide-y">
      {OTHER_INCIDENTS.map(i => (
        <li key={i.id}>
          <button onClick={() => onPreview(i.id)} className={ROW}>
            <span className="min-w-0"><span className="block text-[15px] font-medium text-foreground">{i.title}</span><span className="text-[13.5px] text-muted-foreground">{i.model}</span></span>
            <span className="text-[14px] text-ink2">{i.type}</span>
            <span className="text-[14px] text-muted-foreground">{i.state}</span>
            <span className="text-[14px] text-muted-foreground @3xl:text-right">{i.when}</span>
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
          <span className="min-w-0"><span className="block text-[15px] font-medium text-foreground">Fraud model precision dropped</span><span className="text-[13.5px] text-muted-foreground">INC-2041 · fraud-score-v4.2</span></span>
          <span className="text-[14px] text-ink2">Data pipeline</span>
          <span className={cx('text-[14px]', open ? 'text-bad' : 'text-ok')}>{stageLabel(s)}</span>
          <span className="text-[14px] text-muted-foreground @3xl:text-right">Today</span>
        </button>
      </Card>
      <Card>
        <CardHeader title="Earlier" />
        <div className="border-t"><IncidentRows onPreview={onPreview} /></div>
      </Card>
    </div>
  )
}
