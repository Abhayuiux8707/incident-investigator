import { ChevronRight } from 'lucide-react'
import type { Scenario } from '../engine'
import { Card, CardHeader, Pill, cx } from '../ui'
import { FnChip } from './Query'

type Tone = 'ok' | 'bad' | 'warn' | 'info' | 'neutral'

function PageTitle({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <h1 className="text-[22px] font-semibold tracking-tight @3xl:text-2xl">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{sub}</p>
    </div>
  )
}

// ------------------------------------------------------------------ models
const M_ROW = 'grid w-full grid-cols-1 gap-1 px-5 py-3.5 text-left @3xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_150px_96px] @3xl:items-center @3xl:gap-4'

export function ModelsPage({ s, onOpenIncident }: { s: Scenario; onOpenIncident: () => void }) {
  const open = s.stage !== 'resolved'
  const fraudNow = s.stage === 'resolved' ? (s.recovery.at(-1) ?? 90.1) : 83.0
  const models: { id: string; purpose: string; metric: string; normal: string; status: string; tone: Tone; trained: string; incident?: boolean }[] = [
    { id: 'fraud-score-v4.2', purpose: 'Card fraud scoring, real time', metric: `Precision ${fraudNow.toFixed(1)}%`, normal: 'normally 91.1%',
      status: open ? 'Incident open' : 'Healthy', tone: open ? 'bad' : 'ok', trained: '12 Nov', incident: true },
    { id: 'credit-limit-v2', purpose: 'Credit limit suggestions', metric: 'Response 118 ms', normal: 'alert above 150 ms', status: 'Watching', tone: 'warn', trained: '28 Oct' },
    { id: 'churn-v7', purpose: 'Customer churn risk, weekly', metric: 'Precision 74.2%', normal: 'labels arriving late', status: 'Waiting on data', tone: 'info', trained: '03 Nov' },
    { id: 'aml-screen-v3', purpose: 'Money-laundering screening', metric: 'Fraud caught 92.4%', normal: 'normally 92.1%', status: 'Healthy', tone: 'ok', trained: '21 Oct' },
    { id: 'merchant-risk-v1', purpose: 'New merchant risk', metric: 'Precision 88.7%', normal: 'normally 88.5%', status: 'Healthy', tone: 'ok', trained: '14 Oct' },
  ]
  return (
    <div className="space-y-6">
      <PageTitle title="Models" sub="Models in production on Card fraud · Production, and how each is doing now." />
      <Card>
        <div className={cx(M_ROW, 'hidden py-2.5 text-[12px] text-muted-foreground @3xl:grid')}>
          <span>Model</span><span>Key measure</span><span>Status</span><span className="text-right">Last trained</span>
        </div>
        <ul className="divide-y border-t">
          {models.map(m => {
            const body = (
              <>
                <span className="min-w-0"><span className="block font-mono text-[13px] text-foreground">{m.id}</span><span className="text-[12px] text-muted-foreground">{m.purpose}</span></span>
                <span className="min-w-0 text-[13px] tabular-nums"><span className={cx('block', m.tone === 'bad' ? 'text-bad' : 'text-foreground')}>{m.metric}</span><span className="text-[12px] text-muted-foreground">{m.normal}</span></span>
                <span><Pill tone={m.tone}>{m.status}</Pill></span>
                <span className="flex items-center gap-1 text-[12.5px] text-muted-foreground @3xl:justify-end">{m.trained}{m.incident && open && <ChevronRight size={14} className="text-primary" />}</span>
              </>
            )
            return (
              <li key={m.id}>
                {m.incident && open
                  ? <button onClick={onOpenIncident} className={cx(M_ROW, 'transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50')} aria-label={`${m.id}: open incident INC-2041`}>{body}</button>
                  : <div className={M_ROW}>{body}</div>}
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ monitoring
// What is being watched, how, and how often. Every check runs inside Teradata.
const C_ROW = 'grid grid-cols-1 gap-1.5 px-5 py-3.5 @3xl:grid-cols-[minmax(0,2fr)_100px_minmax(0,1fr)_minmax(0,1fr)] @3xl:items-center @3xl:gap-4'

export function MonitoringPage({ s }: { s: Scenario }) {
  const resolved = s.stage === 'resolved'
  const checks: { name: string; model: string; fn: string; every: string; result: string; tone: Tone; added?: boolean }[] = [
    { name: 'Precision below 85% for 6 hours', model: 'fraud-score-v4.2', fn: 'SQL', every: 'Every hour', result: resolved ? 'Passing' : 'Failing · 83.0%', tone: resolved ? 'ok' : 'bad' },
    { name: 'Input drift above 0.25', model: 'fraud-score-v4.2', fn: 'TD_CategoricalSummary', every: 'Every 6 hours', result: resolved ? 'Passing' : 'Failing · merchant category', tone: resolved ? 'ok' : 'bad' },
    ...(s.flags.scheduled ? [{ name: 'More than 5% of merchant categories missing', model: 'fraud-score-v4.2', fn: 'SQL', every: 'Every hour', result: 'Passing · 0.4%', tone: 'ok' as Tone, added: true }] : []),
    { name: 'Fraud caught below 75%', model: 'fraud-score-v4.2', fn: 'SQL', every: 'Every hour', result: 'Passing · 78.4%', tone: 'ok' },
    { name: 'Response time above 150 ms', model: 'credit-limit-v2', fn: 'TD_UnivariateStatistics', every: 'Every 15 min', result: 'Close · 118 ms', tone: 'warn' },
    { name: 'Labels more than 48 h late', model: 'churn-v7', fn: 'SQL', every: 'Daily', result: 'Late · one vendor', tone: 'info' },
    { name: 'Fraud caught below 90%', model: 'aml-screen-v3', fn: 'SQL', every: 'Every hour', result: 'Passing · 92.4%', tone: 'ok' },
    { name: 'Input drift above 0.25', model: 'merchant-risk-v1', fn: 'TD_CategoricalSummary', every: 'Daily', result: 'Passing', tone: 'ok' },
  ]
  const failing = checks.filter(c => c.tone === 'bad').length
  return (
    <div className="space-y-6">
      <PageTitle title="Monitoring" sub="The checks that watch each model. They run inside Teradata on a schedule; no data leaves it." />
      <Card>
        <CardHeader title={`${checks.length} checks`} subtitle={failing ? `${failing} failing, both on fraud-score-v4.2` : 'All passing or within limits'} />
        <div className={cx(C_ROW, 'hidden border-t py-2.5 text-[12px] text-muted-foreground @3xl:grid')}>
          <span>Check</span><span>Runs</span><span>How</span><span>Last result</span>
        </div>
        <ul className="divide-y border-t">
          {checks.map((c, i) => (
            <li key={i} className={C_ROW}>
              <span className="min-w-0">
                <span className="block text-[13px] text-foreground">{c.name}</span>
                <span className="text-[12px] text-muted-foreground"><span className="font-mono">{c.model}</span>{c.added && <span className="text-agent"> · added after INC-2041</span>}</span>
              </span>
              <span className="text-[12.5px] text-ink2">{c.every}</span>
              <span><FnChip fn={c.fn} /></span>
              <span><Pill tone={c.tone}>{c.result}</Pill></span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
