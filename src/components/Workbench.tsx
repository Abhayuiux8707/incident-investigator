import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { History, Play, Plus, X, ChevronDown, Table2 } from 'lucide-react'
import { Q } from '../data'
import { AgentMark, Button, cx } from '../ui'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

// ------------------------------------------------------------------ shared: results that come back from Teradata
type Result = { cols: string[]; rows: (string | number)[][]; note?: string; scanned: string; secs: number }
const RESULTS: Record<string, Result> = {
  onset: { cols: ['hr', 'precision'], rows: [['Sat 00:00', 0.912], ['Sat 01:00', 0.909], ['Sat 02:00', 0.871], ['Sat 03:00', 0.836], ['Sat 04:00', 0.829], ['…', '…']], note: 'Precision falls in the hour after 02:00 and stays down.', scanned: '14.6M', secs: 1.8 },
  psi: { cols: ['merchant_category', 'weekend_share', 'training_share'], rows: [['grocery', '18.2%', '18.9%'], ['travel', '6.1%', '6.4%'], ['electronics', '9.8%', '10.1%'], ['(missing)', '31.0%', '0.2%'], ['…', '…', '…']], note: 'Only merchant_category moved: drift (PSI) 0.41. 41 other inputs are stable.', scanned: '18.2M', secs: 4.1 },
  pipeDeploy: { cols: ['event_ts', 'job_name', 'version', 'level', 'message'], rows: [['Sat 02:00', 'merchant_features_daily', 'v3.9', 'INFO', 'Deploy started'], ['Sat 02:04', 'merchant_features_daily', 'v3.9', 'WARN', '14,203 merchant codes not recognised'], ['Sat 02:06', 'merchant_features_daily', 'v3.9', 'INFO', 'Backfill complete']], scanned: '2.1K', secs: 0.4 },
  flagRate: { cols: ['merchant_type', 'flags_per_1000'], rows: [['new merchant', 41.8], ['existing', 6.2]], scanned: '14.6M', secs: 1.6 },
  registryNoChange: { cols: ['model_id', 'version', 'threshold', 'changed_at', 'changed_by'], rows: [], note: 'No rows: the model and its threshold did not change in 30 days.', scanned: '412', secs: 0.2 },
}
const MISSING_SQL = `-- Added by Terra: share of rows with no merchant category, per hour
SELECT DATE_TRUNC('hour', score_ts) AS hr,
       AVG(CASE WHEN merchant_category IS NULL THEN 1.0 ELSE 0 END) AS missing_share
FROM fraud.features_scored
WHERE score_ts >= TIMESTAMP '2026-12-04 18:30:00'
GROUP BY 1 ORDER BY 1;`
const MISSING: Result = { cols: ['hr', 'missing_share'], rows: [['Sat 01:00', '0.2%'], ['Sat 02:00', '18.6%'], ['Sat 03:00', '31.0%'], ['Mon 08:00', '31.1%']], note: 'Missing categories jump at 02:00, the minute the pipeline update landed.', scanned: '18.2M', secs: 1.4 }
const resultFor = (sql: string): Result => {
  if (sql.includes('missing_share')) return MISSING
  const hit = (Object.keys(RESULTS) as (keyof typeof Q)[]).find(k => Q[k] && sql.trim() === Q[k].sql.trim())
  return hit ? RESULTS[hit] : { cols: ['merchant_category', 'txns'], rows: [['grocery', 412_880], ['electronics', 221_904], ['(missing)', 702_113], ['travel', 140_366]], scanned: '18.2M', secs: 1.2 }
}

function ResultView({ r }: { r: Result }) {
  return (
    <div className="space-y-2">
      <p className="text-[12.5px] text-muted-foreground">Scanned {r.scanned} rows · returned {r.rows.length} · {r.secs} s · ran inside Teradata</p>
      {r.rows.length > 0 && (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader><TableRow>{r.cols.map(c => <TableHead key={c} className="h-8 text-[12.5px]">{c}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{r.rows.map((row, i) => <TableRow key={i}>{row.map((v, j) => <TableCell key={j} className="py-1.5 text-[13px] tabular-nums">{typeof v === 'number' ? v.toLocaleString() : v}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        </div>
      )}
      {r.note && <p className="text-[13px] text-ink2">{r.note}</p>}
    </div>
  )
}

// One slim line: the file and its state on the left, actions on the right. The tab above already names the tool.
function PanelHeader({ title, sub, onClose, children }: { title: string; sub: string; onClose?: () => void; children?: ReactNode }) {
  return (
    <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b px-3">
      <div className="flex min-w-0 items-baseline gap-2 text-[13px]">
        <span className="truncate font-medium text-foreground">{title}</span>
        <span className="truncate text-muted-foreground">{sub}</span>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {children}
        {onClose && <Button size="sm" variant="ghost" className="size-8 p-0" onClick={onClose} aria-label={`Close ${title}`}><X /></Button>}
      </div>
    </header>
  )
}

// Terra's presence inside code: a caret with its name, like a collaborator in a shared editor.
export function TerraCaret() {
  return (
    <span className="relative inline-block h-[1.15em] w-[2px] translate-y-[3px] bg-agent-accent align-baseline" aria-label="Terra is typing">
      <span className="absolute -top-[18px] left-0 rounded-sm rounded-bl-none bg-agent-accent px-1 py-px text-[10.5px] leading-none font-medium whitespace-nowrap text-white">Terra</span>
    </span>
  )
}

const CODE = 'w-full resize-none bg-transparent font-mono text-[13px] leading-relaxed text-foreground outline-none'
const rowsOf = (t: string) => Math.max(1, t.split('\n').length)

// ------------------------------------------------------------------ notebook: the investigation as runnable cells
type Cell = { id: number; kind: 'md' | 'sql' | 'py'; src: string; out?: ReactNode; n?: number; running?: boolean; typing?: boolean }
const PY_OUT: Record<string, string> = {
  connect: 'Connected to Teradata Vantage · database fraud',
  missing: 'hr          missing_merchant_category\nSat 01:00   0.2%\nSat 02:00   18.6%\nSat 03:00   31.0%\nSat 04:00   31.1%',
}
const START: Cell[] = [
  { id: 1, kind: 'md', src: '# INC-2041 · Precision drop on fraud-score-v4.2\nEvery query Terra ran. Edit any cell and run it again.' },
  { id: 2, kind: 'py', src: "from teradataml import create_context, DataFrame\ncreate_context(host='vantage-prod', database='fraud')" },
  { id: 3, kind: 'sql', src: Q.onset.sql },
  { id: 4, kind: 'md', src: '## What changed\nOnly one input moved. Check its drift against training data.' },
  { id: 5, kind: 'sql', src: Q.psi.sql },
  { id: 6, kind: 'sql', src: Q.pipeDeploy.sql },
  { id: 7, kind: 'py', src: "df = DataFrame('fraud.features_scored')\ndf[df.merchant_category.isna()].groupby('hr').count()" },
]

export function NotebookPanel({ onClose }: { onClose?: () => void }) {
  const [cells, setCells] = useState<Cell[]>(START)
  const [count, setCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [terraId, setTerraId] = useState<number | null>(null)
  const patch = (id: number, p: Partial<Cell>) => setCells(cs => cs.map(c => (c.id === id ? { ...c, ...p } : c)))

  const outFor = (c: Cell): ReactNode => c.kind === 'sql'
    ? <ResultView r={resultFor(c.src)} />
    : <pre className="font-mono text-[13px] whitespace-pre-wrap text-ink2">{c.src.includes('create_context') ? PY_OUT.connect : c.src.includes('isna') ? PY_OUT.missing : 'Done.'}</pre>

  const run = (c: Cell, n: number) => new Promise<void>(res => {
    patch(c.id, { running: true, out: undefined })
    setTimeout(() => { patch(c.id, { running: false, n, out: outFor(c) }); res() }, c.kind === 'sql' ? 700 : 400)
  })
  const runOne = (c: Cell) => { const n = count + 1; setCount(n); run(c, n) }
  const runAll = async () => {
    setBusy(true)
    let n = count
    for (const c of cells) if (c.kind !== 'md') { n += 1; setCount(n); await run(c, n) }
    setBusy(false)
  }
  // Terra writes a cell in front of her, like a collaborator typing in a shared notebook, then runs it.
  // Bring Terra's work into view: the new cell as it starts typing, then its result.
  const follow = (id: number, block: ScrollLogicalPosition) => requestAnimationFrame(() =>
    document.querySelector(`[data-cell="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block }))
  const terraAdd = () => {
    const id = Date.now()
    setTerraId(id)
    setCells(cs => [...cs, { id, kind: 'sql', src: '', typing: true }])
    follow(id, 'center')
    let i = 0
    const t = setInterval(() => {
      i = Math.min(MISSING_SQL.length, i + 3)
      patch(id, { src: MISSING_SQL.slice(0, i) })
      if (i >= MISSING_SQL.length) {
        clearInterval(t)
        patch(id, { typing: false })
        setCount(n => { run({ id, kind: 'sql', src: MISSING_SQL }, n + 1).then(() => { follow(id, 'end'); setTimeout(() => setTerraId(null), 1600) }); return n + 1 })
      }
    }, 24)
  }
  const add = (kind: Cell['kind']) => setCells(cs => [...cs, { id: Date.now(), kind, src: kind === 'sql' ? 'SELECT TOP 10 * FROM fraud.features_scored;' : '' }])

  return (
    <section className="flex h-full min-h-0 flex-col bg-background" aria-label="Notebook">
      <PanelHeader title="inc_2041_investigation.ipynb" sub={busy ? 'Running…' : 'Python 3'} onClose={onClose}>
        <Tooltip><TooltipTrigger asChild>
          <Button size="sm" variant="ghost" className="h-8 text-[13px]" onClick={terraAdd} disabled={busy || cells.some(c => c.typing)} aria-label="Ask Terra to add a check"><AgentMark size={15} active={cells.some(c => c.typing)} />Add check</Button>
        </TooltipTrigger><TooltipContent>Terra writes and runs a new check</TooltipContent></Tooltip>
        <Button size="sm" variant="ghost" className="h-8 text-[13px]" onClick={runAll} disabled={busy}>{busy ? <Spinner className="size-3.5" /> : <Play />}Run all</Button>
      </PanelHeader>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {cells.map(c => c.kind === 'md' ? (
          <div key={c.id} className="rounded-md px-3 py-1 hover:bg-muted/40">
            {c.src.split('\n').map((l, i) => l.startsWith('# ') ? <h3 key={i} className="text-[16px] font-semibold">{l.slice(2)}</h3>
              : l.startsWith('## ') ? <h4 key={i} className="mt-1 text-[14px] font-semibold">{l.slice(3)}</h4>
              : <p key={i} className="mt-1 text-[13.5px] text-ink2">{l}</p>)}
          </div>
        ) : (
          <div key={c.id} data-cell={c.id} className="flex scroll-my-4 gap-2">
            <div className="w-9 shrink-0 pt-2.5 text-right text-[12px] text-muted-foreground tabular-nums">[{c.running ? '*' : c.n ?? ' '}]</div>
            <div className={cx('min-w-0 flex-1 rounded-md border transition-shadow duration-500', terraId === c.id && 'border-agent-accent/50 ring-2 ring-agent-accent/20')}>
              <div className="flex items-center justify-between border-b bg-muted/40 px-2 py-1">
                <span className="text-[12px] font-medium text-muted-foreground">{c.kind === 'sql' ? 'SQL · Teradata' : 'Python'}</span>
                <Tooltip><TooltipTrigger asChild>
                  <Button size="sm" variant="ghost" className="size-7 p-0" onClick={() => runOne(c)} disabled={c.running} aria-label="Run cell">{c.running ? <Spinner className="size-3.5" /> : <Play className="size-3.5" />}</Button>
                </TooltipTrigger><TooltipContent>Run cell · Shift+Enter</TooltipContent></Tooltip>
              </div>
              {c.typing ? <pre className={cx(CODE, 'px-3 py-2 whitespace-pre-wrap')}>{c.src}<TerraCaret /></pre> : <textarea value={c.src} rows={rowsOf(c.src)} spellCheck={false} aria-label={`${c.kind === 'sql' ? 'SQL' : 'Python'} cell`}
                onChange={e => patch(c.id, { src: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); runOne(c) } }}
                className={cx(CODE, 'px-3 py-2')} />}
              {c.out && <div className="border-t px-3 py-2.5">{c.out}</div>}
            </div>
          </div>
        ))}
        <div className="flex gap-2 pl-11">
          <Button size="sm" variant="ghost" onClick={() => add('py')}><Plus />Python</Button>
          <Button size="sm" variant="ghost" onClick={() => add('sql')}><Plus />SQL</Button>
        </div>
      </div>
    </section>
  )
}

// ------------------------------------------------------------------ SQL editor: run queries on Teradata, with Terra's history
const HISTORY: { label: string; key: keyof typeof Q }[] = [
  { label: 'Precision by hour', key: 'onset' },
  { label: 'Drift in merchant_category', key: 'psi' },
  { label: 'Pipeline job log, Sat 00:00–04:00', key: 'pipeDeploy' },
  { label: 'Flag rate by merchant type', key: 'flagRate' },
  { label: 'Model registry changes', key: 'registryNoChange' },
]

export function SqlPanel({ onClose }: { onClose?: () => void }) {
  const [sql, setSql] = useState(Q.flagRate.sql)
  const [res, setRes] = useState<Result | null>(null)
  const [running, setRunning] = useState(false)
  const [tab, setTab] = useState<'results' | 'history'>('results')
  const [db, setDb] = useState(false)
  const run = () => { setRunning(true); setTab('results'); setTimeout(() => { setRes(resultFor(sql)); setRunning(false) }, 650) }

  return (
    <section className="flex h-full min-h-0 flex-col bg-background" aria-label="SQL editor">
      <PanelHeader title="Teradata Vantage" sub="Read-only" onClose={onClose}>
        <Button size="sm" variant="primary" onClick={run} disabled={running || !sql.trim()}>{running ? <Spinner className="size-3.5" /> : <Play />}Run</Button>
      </PanelHeader>
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2 text-[13px]">
        <button onClick={() => setDb(v => !v)} aria-expanded={db} className="flex items-center gap-1.5 rounded-md border px-2 py-1 hover:bg-muted/50">
          <Table2 className="size-3.5 text-muted-foreground" />fraud<ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
        <span className="text-muted-foreground">Ctrl+Enter to run</span>
      </div>
      <AnimatePresence initial={false}>{db && (
        <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="shrink-0 overflow-hidden border-b">
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 px-4 py-2.5 text-[13px] text-ink2">
            {['fraud.features_scored', 'fraud.scored_alerts', 'fraud.features_training', 'ops.pipeline_job_log', 'ops.infra_change_log', 'mlops.model_registry_history'].map(t => (
              <li key={t}><button onClick={() => setSql(`SELECT TOP 10 *\nFROM ${t};`)} className="truncate hover:text-foreground hover:underline">{t}</button></li>
            ))}
          </ul>
        </motion.div>
      )}</AnimatePresence>
      <div className="shrink-0 border-b">
        <textarea value={sql} onChange={e => setSql(e.target.value)} rows={Math.min(14, rowsOf(sql) + 1)} spellCheck={false} aria-label="SQL"
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run() } }}
          className={cx(CODE, 'px-4 py-3')} />
      </div>
      <div className="flex shrink-0 gap-4 border-b px-4" role="tablist">
        {(['results', 'history'] as const).map(t => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={cx('flex items-center gap-1.5 border-b-2 py-2 text-[13px] capitalize', tab === t ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {t === 'history' && <History className="size-3.5" />}{t === 'history' ? 'Terra’s queries' : 'Results'}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === 'results'
          ? running ? <p className="flex items-center gap-2 text-[13px] text-muted-foreground"><Spinner className="size-3.5" />Running inside Teradata…</p>
            : res ? <ResultView r={res} /> : <p className="text-[13px] text-muted-foreground">Run a query to see results here. Nothing leaves Teradata.</p>
          : <ul className="divide-y rounded-md border">
            {HISTORY.map(h => (
              <li key={h.key}>
                <button onClick={() => { setSql(Q[h.key].sql); setTab('results'); setRes(null) }} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-muted/50">
                  <span className="text-[13.5px] text-foreground">{h.label}</span>
                  <span className="shrink-0 text-[12px] text-muted-foreground">{Q[h.key].stats?.secs} s</span>
                </button>
              </li>
            ))}
          </ul>}
      </div>
    </section>
  )
}
