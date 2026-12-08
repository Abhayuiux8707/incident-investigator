import { useState, type ReactNode } from 'react'
import { AlertCircle, ChevronLeft, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import type { Scenario } from '../engine'
import { Button, Card, CardHeader, Pill, cx } from '../ui'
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
type Model = { id: string; purpose: string; metric: string; normal: string; status: string; tone: Tone; trained: string; owner: string; checks: number; incident?: boolean }

const TH = 'whitespace-nowrap px-4 py-3 text-left text-[13px] font-medium text-ink2'
const TD = 'px-4 py-3.5 text-[14px]'

function useModels(s: Scenario): Model[] {
  const open = s.stage !== 'resolved'
  const fraudNow = s.stage === 'resolved' ? (s.recovery.at(-1) ?? 90.1) : 83.0
  return [
    { id: 'fraud-score-v4.2', purpose: 'Card fraud scoring, real time', metric: `Precision ${fraudNow.toFixed(1)}%`, normal: 'normally 91.1%',
      status: open ? 'Incident open' : 'Healthy', tone: open ? 'bad' : 'ok', trained: '12 Nov', owner: 'Maya', checks: s.flags.scheduled ? 4 : 3, incident: open },
    { id: 'credit-limit-v2', purpose: 'Credit limit suggestions', metric: 'Response 118 ms', normal: 'alert above 150 ms', status: 'Watching', tone: 'warn', trained: '28 Oct', owner: 'Arjun', checks: 1 },
    { id: 'churn-v7', purpose: 'Customer churn risk, weekly', metric: 'Precision 74.2%', normal: 'labels arriving late', status: 'Waiting on data', tone: 'info', trained: '03 Nov', owner: 'Priya', checks: 1 },
    { id: 'aml-screen-v3', purpose: 'Money-laundering screening', metric: 'Fraud caught 92.4%', normal: 'normally 92.1%', status: 'Healthy', tone: 'ok', trained: '21 Oct', owner: 'Maya', checks: 1 },
    { id: 'merchant-risk-v1', purpose: 'New merchant risk', metric: 'Precision 88.7%', normal: 'normally 88.5%', status: 'Healthy', tone: 'ok', trained: '14 Oct', owner: 'Arjun', checks: 1 },
  ]
}

export function ModelsPage({ s, onOpenIncident }: { s: Scenario; onOpenIncident: () => void }) {
  const models = useModels(s)
  const [sel, setSel] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [st, setSt] = useState('All statuses')
  const m = models.find(x => x.id === sel)
  const statuses = ['All statuses', ...new Set(models.map(x => x.status))]
  const rows = models.filter(x => (st === 'All statuses' || x.status === st) && (x.id + x.purpose + x.owner).toLowerCase().includes(q.toLowerCase()))
  if (m) return <ModelDetail m={m} s={s} onBack={() => setSel(null)} onOpenIncident={onOpenIncident} />
  return (
    <div className="space-y-6">
      <PageTitle title="Models" sub="Models in production on Card fraud · Production, and how each is doing now." />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-[360px]">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search models" aria-label="Search models" className="h-9 pl-9 text-[14px]" />
        </div>
        <span className="ml-auto text-[13px] text-muted-foreground">{rows.length} of {models.length} models</span>
        <select value={st} onChange={e => setSt(e.target.value)} aria-label="Filter by status"
          className="h-9 rounded-md border bg-background px-3 text-[14px] shadow-xs focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
          {statuses.map(o => <option key={o}>{o}</option>)}
        </select>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead className="border-b bg-muted/50">
            <tr><th className={TH}>Model</th><th className={TH}>Description</th><th className={TH}>Status</th><th className={TH}>Key measure</th><th className={TH}>Owner</th><th className={TH}>Last trained</th></tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(x => (
              <tr key={x.id} onClick={() => setSel(x.id)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && setSel(x.id)}
                className="cursor-pointer transition hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none">
                <td className={cx(TD, 'whitespace-nowrap font-medium text-foreground')}>{x.id}</td>
                <td className={cx(TD, 'text-ink2')}>{x.purpose}</td>
                <td className={TD}><Pill tone={x.tone}>{x.status}</Pill></td>
                <td className={cx(TD, 'whitespace-nowrap tabular-nums', x.tone === 'bad' ? 'text-bad' : 'text-foreground')}>{x.metric}</td>
                <td className={cx(TD, 'text-ink2')}>{x.owner}</td>
                <td className={cx(TD, 'whitespace-nowrap text-muted-foreground')}>{x.trained}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className={cx(TD, 'py-10 text-center text-muted-foreground')}>No models match. Try a different search or status.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

function Stat({ k, v, sub }: { k: string; v: ReactNode; sub: string }) {
  return (
    <div className="rounded-lg border bg-card px-4 py-3">
      <div className="text-[12px] font-medium tracking-wide text-muted-foreground uppercase">{k}</div>
      <div className="mt-1.5 text-[18px] font-semibold text-foreground">{v}</div>
      <div className="mt-0.5 text-[13px] text-muted-foreground">{sub}</div>
    </div>
  )
}

function ModelDetail({ m, s, onBack, onOpenIncident }: { m: Model; s: Scenario; onBack: () => void; onOpenIncident: () => void }) {
  const checks = allChecks(s).filter(c => c.model === m.id)
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2">
        <Button variant="ghost" size="sm" className="-ml-2 mt-0.5 size-8 p-0" onClick={onBack} aria-label="Back to models"><ChevronLeft className="size-5" /></Button>
        <div>
          <h1 className="font-mono text-[22px] font-semibold tracking-tight">{m.id}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{m.purpose}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-3">
        <Stat k="Status" v={<Pill tone={m.tone}>{m.status}</Pill>} sub={`Owner: ${m.owner}`} />
        <Stat k="Key measure" v={<span className={cx('tabular-nums', m.tone === 'bad' && 'text-bad')}>{m.metric}</span>} sub={m.normal} />
        <Stat k="Last trained" v={m.trained} sub="Runs inside Teradata" />
      </div>
      {m.incident && (
        <div className="flex flex-col gap-3 rounded-lg border border-bad/25 bg-bad-soft px-4 py-3 @3xl:flex-row @3xl:items-center">
          <AlertCircle size={16} className="shrink-0 text-bad" />
          <div className="min-w-0 flex-1 text-[13px]">
            <div className="font-medium text-foreground">INC-2041 · Fraud model precision dropped</div>
            <div className="text-ink2">About 1,900 good transactions a day are being flagged as fraud. The assistant has found the likely cause.</div>
          </div>
          <Button variant="primary" size="sm" onClick={onOpenIncident}>Open incident</Button>
        </div>
      )}
      <Card className="overflow-x-auto">
        <CardHeader title="Checks on this model" subtitle="Run inside Teradata on a schedule" />
        <table className="w-full min-w-[600px] border-t">
          <thead className="border-b bg-muted/50"><tr><th className={TH}>Check</th><th className={TH}>Runs</th><th className={TH}>How</th><th className={TH}>Last result</th></tr></thead>
          <tbody className="divide-y">
            {checks.map((c, i) => (
              <tr key={i}>
                <td className={cx(TD, 'font-medium text-foreground')}>{c.name}{c.added && <span className="text-agent"> · added after INC-2041</span>}</td>
                <td className={cx(TD, 'text-ink2')}>{c.every}</td>
                <td className={TD}><FnChip fn={c.fn} /></td>
                <td className={TD}><Pill tone={c.tone}>{c.result}</Pill></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ monitoring
// What is being watched, how, and how often. Every check runs inside Teradata.

type Check = { name: string; model: string; fn: string; every: string; result: string; tone: Tone; added?: boolean }
function allChecks(s: Scenario): Check[] {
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
  return checks
}

export function MonitoringPage({ s }: { s: Scenario }) {
  const checks = allChecks(s)
  const failing = checks.filter(c => c.tone === 'bad').length
  return (
    <div className="space-y-6">
      <PageTitle title="Monitoring" sub="The checks that watch each model. They run inside Teradata on a schedule; no data leaves it." />
      <Card>
        <CardHeader title={`${checks.length} checks`} subtitle={failing ? `${failing} failing, both on fraud-score-v4.2` : 'All passing or within limits'} />
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] border-t">
          <thead className="border-b bg-muted/50"><tr><th className={TH}>Check</th><th className={TH}>Model</th><th className={TH}>Runs</th><th className={TH}>How</th><th className={TH}>Last result</th></tr></thead>
          <tbody className="divide-y">
            {checks.map((c, i) => (
              <tr key={i}>
                <td className={cx(TD, 'font-medium text-foreground')}>{c.name}{c.added && <span className="text-agent"> · added after INC-2041</span>}</td>
                <td className={cx(TD, 'font-mono text-ink2')}>{c.model}</td>
                <td className={cx(TD, 'text-ink2')}>{c.every}</td>
                <td className={TD}><FnChip fn={c.fn} /></td>
                <td className={TD}><Pill tone={c.tone}>{c.result}</Pill></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
    </div>
  )
}
