import { useState } from 'react'
import { Activity, AlertOctagon, CalendarClock, CheckCircle2, Circle, Copy, Database, Download, FileText, ListChecks, Loader2, RotateCcw, ScrollText, Timer } from 'lucide-react'
import { fmt, SCHEDULED_CHECK, SOURCE_ORDER, type TZ } from '../data'
import { clockDate, type Scenario } from '../engine'
import { RecoveryArea } from './charts'
import { QueryBlock, download } from './Query'
import { Button, Card, CardHeader, Pill, cx } from '../ui'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function Execution({ s }: { s: Scenario }) {
  const last = s.approved[s.approved.length - 1]
  if (!last) return null
  const target = s.stage === 'reopened' ? 90.1 : last.option.precision
  return (
    <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[1fr_1.6fr]">
      <Card>
        <CardHeader icon={<ListChecks size={15} />} title="Applying the fix" subtitle={`Approved by you · ${last.option.title}`} />
        <ol className="space-y-1 px-5 pb-5">
          {s.exec.map((st, i) => (
            <li key={i} className="flex items-start gap-3 py-1.5 text-[13px]">
              {st.state === 'done' ? <CheckCircle2 size={15} className="mt-0.5 text-ok" /> : st.state === 'running' ? <Loader2 size={15} className="mt-0.5 animate-spin text-agent" /> : <Circle size={15} className="mt-0.5 text-faint" />}
              <span className={cx(st.state === 'pending' ? 'text-muted-foreground' : 'text-foreground')}>{st.label}</span>
            </li>
          ))}
        </ol>
      </Card>
      <Card>
        <CardHeader icon={<Activity size={15} />} title="Is it working?" subtitle="Measured precision after the change, against the estimate"
          right={s.stage === 'reopened' ? <Pill tone="bad"><AlertOctagon />Not recovering</Pill> : s.stage === 'monitoring' ? <Pill tone="agent"><Loader2 className="animate-spin" />Watching</Pill> : s.recovery.length ? <Pill tone="ok">Recovered</Pill> : <Pill>Waiting</Pill>} />
        <RecoveryArea points={s.recovery} target={target} bad={s.stage === 'reopened'} />
        {s.stage === 'reopened' && (
          <div className="mx-5 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md bg-bad-soft px-4 py-3">
            <p className="text-[13px] leading-relaxed text-foreground">Precision stayed at <b className="text-bad">84.2%</b>. The assistant estimated 90.1%, so its diagnosis was incomplete.</p>
            <Button variant="secondary" size="sm" onClick={() => s.act('reinvestigate')}><RotateCcw />Re-open</Button>
          </div>
        )}
      </Card>
    </div>
  )
}

export function Resolution({ s, tz }: { s: Scenario; tz: TZ }) {
  const [report, setReport] = useState(false)
  const final = s.recovery.at(-1) ?? 83
  const last = s.approved[s.approved.length - 1]
  const cause = [...s.causes].sort((a, b) => b.confidence - a.confidence)[0]
  const minutes = s.audit.find(a => a.kind === 'decision' && a.text.startsWith('Approved'))?.at ?? s.clock
  const readCount = SOURCE_ORDER.filter(id => s.sources[id] === 'done').length
  const decisions = [
    s.flags.challenged || s.flags.disputed.length ? 'disagreed' : null,
    s.flags.context ? 'added context' : null,
    s.approved.length > 1 ? `${s.approved.length} approvals` : s.approved.length ? 'approved' : null,
  ].filter(Boolean) as string[]
  const decisionCount = (s.flags.challenged ? 1 : 0) + s.flags.disputed.length + (s.flags.context ? 1 : 0) + s.approved.length
  const closed = last?.option.id === 'wait' || last?.option.id === 'retrain'

  return (
    <div className="space-y-4">
      <Card>
        <div className="px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-ok"><CheckCircle2 size={15} />{closed ? 'Closed' : 'Resolved'}</div>
              <h2 className="mt-1.5 text-[20px] font-semibold tracking-tight">{closed ? 'Closed without an immediate fix' : <>Precision is back to <span className="text-ok tabular-nums">{final.toFixed(1)}%</span><span className="text-muted-foreground font-normal"> from 83.0%</span></>}</h2>
              <p className="mt-1 max-w-[72ch] text-[13.5px] text-ink2"><span className="font-medium text-foreground">Cause: {cause.title.toLowerCase()}.</span> {cause.summary}</p>
            </div>
            <Button variant="secondary" onClick={() => setReport(true)}><FileText />Incident report</Button>
          </div>
          <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-4 border-t pt-4 @lg:grid-cols-3">
            <Big k="Alert to decision" v={`${minutes} min`} sub="usually about 4 hours, across 4 tools" />
            <Big k="Sources checked" v={`${readCount} of ${SOURCE_ORDER.length}`} sub={s.flags.context ? 'read-only, plus your input' : 'read-only'} />
            <Big k="Your decisions" v={`${decisionCount}`} sub={decisions.join(' · ')} />
          </dl>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-2">
        <Card>
          <CardHeader icon={<ListChecks size={15} />} title="Suggested follow-ups" subtitle="Drafted by the assistant. Nothing is created until you accept it." />
          <ScheduledCheck s={s} />
          <ul className="divide-y px-5 pb-3">
            <FollowUp who="Data Engineering" what="Fix the merchant code mapping for the new list (14,203 codes)" tag="Ticket draft" />
            <FollowUp who="You" what="Retrain the fraud model on the new merchant categories" tag="Scheduled" />
            {s.flags.round === 2 && <FollowUp who="MLOps" what="Track server threshold settings in the model registry" tag="Ticket draft" />}
            <FollowUp who="Platform admin" what="Connect the business calendar so the assistant can see promotions" tag="Needs admin approval" />
          </ul>
        </Card>
        <Card>
          <CardHeader icon={<ScrollText size={15} />} title="Decision record" subtitle="What was approved, and why" />
          <ul className="divide-y px-5 pb-3">
            {s.approved.map((a, i) => (
              <li key={i} className="py-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13.5px] font-medium">{a.option.title}</span>
                  {a.overrode ? <Pill tone="warn">Your call</Pill> : <Pill tone="agent">As recommended</Pill>}
                </div>
                <p className="mt-1 text-[12.5px] text-muted-foreground">{a.rationale || 'No reason added.'}</p>
              </li>
            ))}
            {s.flags.challenged && <li className="py-2.5 text-[12.5px] text-muted-foreground">You questioned the server upgrade. The assistant checked again, and the check is on record.</li>}
          </ul>
        </Card>
      </div>
      <Report open={report} onClose={() => setReport(false)} s={s} tz={tz} />
    </div>
  )
}

function Big({ k, v, sub }: { k: string; v: string; sub: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-muted-foreground">{k}</dt>
      <dd className="mt-0.5 text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">{v}</dd>
      <dd className="mt-0.5 text-[12px] text-muted-foreground">{sub}</dd>
    </div>
  )
}
// The assistant offers to keep watching for this exact failure. Nothing is created until Maya approves.
function ScheduledCheck({ s }: { s: Scenario }) {
  const [sql, setSql] = useState(false)
  const done = s.flags.scheduled
  return (
    <div className="mx-5 mb-1 rounded-lg bg-muted/70 p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex items-center gap-2 text-[13px] font-medium text-foreground"><CalendarClock size={14} className="text-agent" />Make this a scheduled check</div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink2">Alert you if more than 5% of merchant categories are missing. Checked every hour, inside Teradata.</p>
        </div>
        {done
          ? <Pill tone="ok"><CheckCircle2 />Running hourly</Pill>
          : <div className="flex items-center gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => setSql(v => !v)} aria-expanded={sql}>{sql ? 'Hide SQL' : 'Review SQL'}</Button>
              <Button size="sm" variant="primary" onClick={() => s.act('schedule-check')}>Approve</Button>
            </div>}
      </div>
      {sql && !done && <div className="mt-3"><QueryBlock q={SCHEDULED_CHECK} file="merchant_category_missing.sql" className="bg-card" /></div>}
    </div>
  )
}

function FollowUp({ who, what, tag }: { who: string; what: string; tag: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div><div className="text-[13px] text-foreground">{what}</div><div className="text-[11.5px] text-muted-foreground">{who}</div></div>
      <Pill tone={tag === 'Scheduled' ? 'ok' : tag.startsWith('Needs') ? 'warn' : 'neutral'}>{tag}</Pill>
    </li>
  )
}

const KIND_LABEL = { read: 'Read', decision: 'Decision', write: 'Change', note: 'Note' } as const
export function AuditTable({ s, tz, compact }: { s: Scenario; tz: TZ; compact?: boolean }) {
  const list = (
    <div className={cx(!compact && 'px-3 pb-3')}>
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-14 text-xs text-muted-foreground">Time</TableHead>
            <TableHead className="w-20 text-xs text-muted-foreground">Who</TableHead>
            <TableHead className="w-20 text-xs text-muted-foreground">Type</TableHead>
            <TableHead className="text-xs text-muted-foreground">What happened</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {s.audit.map(a => (
            <TableRow key={a.id}>
              <TableCell className="py-2 align-top font-mono text-[11.5px] text-muted-foreground">{fmt(clockDate(a.at), tz, false)}</TableCell>
              <TableCell className="py-2 align-top">
                <span className={cx('text-xs font-medium', a.actor === 'Maya' ? 'text-warn' : a.actor === 'Agent' ? 'text-agent' : 'text-muted-foreground')}>{a.actor === 'Agent' ? 'Assistant' : a.actor === 'Maya' ? 'You' : a.actor}</span>
              </TableCell>
              <TableCell className="py-2 align-top">
                <Pill tone={a.kind === 'write' ? 'ok' : a.kind === 'decision' ? 'warn' : 'neutral'}>{KIND_LABEL[a.kind]}</Pill>
              </TableCell>
              <TableCell className="py-2 whitespace-normal text-foreground">{a.text}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
  if (compact) return list
  return (
    <Card>
      <CardHeader icon={<Timer size={15} />} title="Audit log" subtitle="Every read, decision and change, in order. Exported with the report." />
      {list}
    </Card>
  )
}

// Every query behind the findings, in the order the evidence lists them, ready to re-run.
function allQueries(s: Scenario) {
  const seen = new Set<string>()
  const parts = ['-- INC-2041 · fraud-score-v4.2 · queries the assistant ran (all read-only, inside Teradata)', '']
  ;[...s.causes].sort((a, b) => b.confidence - a.confidence).forEach(c => c.evidence.forEach(e => {
    if (!e.q || seen.has(e.q.sql)) return
    seen.add(e.q.sql)
    parts.push(`-- ${c.title} · ${e.finding}`, e.q.sql, '')
  }))
  if (s.flags.scheduled) parts.push('-- Scheduled check you approved', SCHEDULED_CHECK.sql, '')
  return parts.join('\n')
}

function Report({ open, onClose, s, tz }: { open: boolean; onClose: () => void; s: Scenario; tz: TZ }) {
  const [copied, setCopied] = useState(false)
  const cause = [...s.causes].sort((a, b) => b.confidence - a.confidence)[0]
  const text = [
    `INCIDENT REPORT · INC-2041 · fraud-score-v4.2`,
    `Opened ${fmt(clockDate(0), tz)} ${tz} · Owner: Maya (Data Science)`,
    ``,
    `SUMMARY`,
    `Precision fell from 91.1% to 83.0% from Sat 02:10. About 1,900 extra transactions a day were wrongly flagged.`,
    `Cause: ${cause.title} (${cause.confidence}% confidence).`,
    ``,
    `EVIDENCE`,
    ...cause.evidence.map(e => `- [${e.source}${e.q ? ` · ${e.q.fn}` : ''}] ${e.finding}`),
    `All checks ran inside Teradata. No data was extracted. Queries: INC-2041-queries.sql`,
    ``,
    `DECISIONS`,
    ...s.approved.map(a => `- Approved: ${a.option.title}${a.overrode ? ' (owner’s call, not the recommendation)' : ''}${a.rationale ? ` · "${a.rationale}"` : ''}`),
    ...(s.flags.challenged ? ['- The owner questioned the server upgrade. It was checked again and recorded.'] : []),
    ``,
    `OUTCOME`,
    `Precision ${(s.recovery.at(-1) ?? 83).toFixed(1)}% after the change.`,
    ``,
    `AUDIT ENTRIES: ${s.audit.length} · drafted by the investigation assistant · reviewed by the owner`,
  ].join('\n')
  const queries = allQueries(s)
  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-[680px]">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><FileText size={16} />Incident report · draft</DialogTitle></DialogHeader>
        <pre className="max-h-[60vh] overflow-y-auto rounded-md border bg-muted px-4 py-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-foreground">{text}</pre>
        <DialogFooter>
          <Button variant="ghost" className="sm:mr-auto" onClick={() => download('INC-2041-queries.sql', queries)}><Database />Download SQL</Button>
          <Button variant="secondary" onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) }}><Copy />{copied ? 'Copied' : 'Copy'}</Button>
          <Button variant="primary" onClick={() => { const b = new Blob([text], { type: 'text/plain' }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'INC-2041-report.txt'; a.click() }}><Download />Download report</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
