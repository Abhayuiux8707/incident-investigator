import { Fragment, useState } from 'react'
import { Activity, AlertOctagon, CalendarClock, CheckCircle2, Circle, Copy, Database, Download, FileText, ListChecks, Loader2, RotateCcw, ScrollText, Clock3, UserCheck, ChevronRight, Eye } from 'lucide-react'
import { fmt, SCHEDULED_CHECK, SOURCE_ORDER, type TZ } from '../data'
import { clockDate, type Scenario } from '../engine'
import { RecoveryArea } from './charts'
import { QueryBlock, download } from './Query'
import { Expand, Button, Card, CardHeader, Pill, cx } from '../ui'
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
            <li key={i} className="flex items-start gap-3 py-1.5 text-[14px]">
              {st.state === 'done' ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-ok" /> : st.state === 'running' ? <Loader2 size={15} className="mt-0.5 shrink-0 animate-spin text-agent" /> : <Circle size={15} className="mt-0.5 shrink-0 text-faint" />}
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
            <p className="text-[14px] leading-relaxed text-foreground">Precision stayed at <b className="text-bad">84.2%</b>. Tera estimated 90.1%, so its diagnosis was incomplete.</p>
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
  const closed = last?.option.id === 'wait' || last?.option.id === 'retrain' || last?.option.id === 'accept'

  return (
    <div className="space-y-4">
      <Card>
        <div className="px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-ok"><CheckCircle2 size={15} className="shrink-0" />{closed ? 'Closed' : 'Resolved'}</div>
              <h2 className="mt-1.5 text-[20px] font-semibold tracking-tight">{last?.option.id === 'accept' ? 'Closed as expected: the drop was planned' : closed ? 'Closed without an immediate fix' : <>Precision is back to <span className="text-ok tabular-nums">{final.toFixed(1)}%</span><span className="text-muted-foreground font-normal"> from 83.0%</span></>}</h2>
              <p className="mt-1 max-w-[72ch] text-[15px] text-ink2"><span className="font-medium text-foreground">Cause: {cause.title.toLowerCase()}.</span> {cause.summary}</p>
            </div>
            <Button onClick={() => setReport(true)} className="border-transparent bg-muted text-primary shadow-none hover:bg-muted/70 hover:text-primary [&_svg]:text-muted-foreground"><FileText />Incident report</Button>
          </div>
        </div>
      </Card>

      <dl className="grid grid-cols-1 gap-4 @3xl:grid-cols-3">
        <Big icon={<Clock3 />} k="Opened to decision" v={`${minutes} min`} sub="Usually about half a day, across 5 tools" />
        <Big icon={<Database />} k="Sources checked" v={`${readCount} of ${SOURCE_ORDER.length}`} sub={s.flags.context ? 'Read-only, plus your input' : 'All read-only'} />
        <Big icon={<UserCheck />} k="Your decisions" v={`${decisionCount}`} sub={decisions.join(' · ').replace(/^./, c => c.toUpperCase())} />
      </dl>

      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-2">
        <Card>
          <CardHeader icon={<ListChecks size={15} />} title="Suggested follow-ups" subtitle="Drafted by Tera. Nothing is created until you accept it." />
          {last?.option.id === 'accept' ? (
            <ul className="divide-y px-5 pb-3">
              <FollowUp who="You" what="Turn this alert back on when v4.3 ships on Wednesday" tag="Scheduled" />
              <FollowUp who="Data Engineering" what="Link planned changes to the pipeline log, so alerts point to them" tag="Ticket draft" />
              <FollowUp who="Platform admin" what="Connect the change calendar so Tera sees planned changes up front" tag="Needs admin approval" />
            </ul>
          ) : <>
          <ScheduledCheck s={s} />
          <ul className="divide-y px-5 pb-3">
            <FollowUp who="Data Engineering" what="Fix the merchant code mapping for the new list (14,203 codes)" tag="Ticket draft" />
            <FollowUp who="You" what="Retrain the fraud model on the new merchant categories" tag="Scheduled" />
            {s.flags.round === 2 && <FollowUp who="MLOps" what="Track server threshold settings in the model registry" tag="Ticket draft" />}
            <FollowUp who="Platform admin" what="Connect the business calendar so Tera can see promotions" tag="Needs admin approval" />
          </ul>
          </>}
        </Card>
        <Card>
          <CardHeader icon={<ScrollText size={15} />} title="Decision record" subtitle="What was approved, by whom, and how it turned out" />
          <ul className="divide-y px-5 pb-3">
            {s.approved.map((a, i) => {
              const now = s.recovery.at(-1)
              return (
                <li key={i} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[15px] font-medium">{a.option.title}</span>
                    {a.overrode ? <Pill tone="warn">Your call</Pill> : <Pill tone="agent">As recommended</Pill>}
                  </div>
                  <dl className="mt-3 grid grid-cols-[130px_minmax(0,1fr)] gap-x-4 gap-y-2 text-[14px]">
                    <dt className="text-muted-foreground">Approved by</dt><dd className="text-foreground">Maya, Data Scientist</dd>
                    <dt className="text-muted-foreground">Expected</dt><dd className="text-foreground tabular-nums">Precision ≈{a.option.precision.toFixed(1)}%</dd>
                    {now !== undefined && <><dt className="text-muted-foreground">Result</dt><dd className="text-ok tabular-nums">Precision {now.toFixed(1)}%</dd></>}
                    <dt className="text-muted-foreground">To undo</dt><dd className="text-foreground">{a.option.rollback}</dd>
                    <dt className="text-muted-foreground">Reason</dt><dd className={a.rationale ? 'text-foreground' : 'text-muted-foreground'}>{a.rationale || 'Not needed. This was the recommended option.'}</dd>
                  </dl>
                </li>
              )
            })}
            {s.flags.challenged && <li className="py-2.5 text-[13.5px] text-muted-foreground">You questioned the server upgrade. Tera checked again, and the check is on record.</li>}
          </ul>
        </Card>
      </div>
      <Report open={report} onClose={() => setReport(false)} s={s} tz={tz} />
    </div>
  )
}

// Same card shape as the Overview summary cards: icon tile, label, number, one line of context.
function Big({ icon, k, v, sub }: { icon: React.ReactNode; k: string; v: string; sub: string }) {
  return (
    <Card className="px-5 py-5">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground [&>svg]:size-6">{icon}</span>
        <div className="min-w-0">
          <dt className="text-[14px] leading-5 font-medium text-ink2">{k}</dt>
          <dd className="text-[24px] leading-7 font-semibold tracking-tight tabular-nums text-foreground">{v}</dd>
        </div>
      </div>
      <dd className="mt-3 text-[14px] text-muted-foreground">{sub}</dd>
    </Card>
  )
}
// Tera offers to keep watching for this exact failure. Nothing is created until Maya approves.
function ScheduledCheck({ s }: { s: Scenario }) {
  const [sql, setSql] = useState(false)
  const done = s.flags.scheduled
  return (
    <div className="mx-5 mb-1 rounded-lg bg-muted/70 p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex items-center gap-2 text-[14px] font-medium text-foreground"><CalendarClock size={14} className="shrink-0 text-agent" />Make this check repeatable</div>
          <p className="mt-1 text-[13.5px] leading-relaxed text-ink2">Alert you if more than 5% of merchant categories go missing again. Runs every hour, inside Teradata.</p>
          <ul className="mt-2.5 space-y-1.5 text-[13.5px] text-ink2">
            {[['A reusable view', 'fraud.v_merchant_category_missing'], ['A procedure anyone can call', 'ops.check_merchant_category()'], ['An hourly schedule', 'alerts the model owner']].map(([k, v]) => (
              <li key={k} className="flex flex-wrap items-baseline gap-x-2"><span className="text-foreground">{k}</span><span className="text-muted-foreground">{v}</span></li>
            ))}
          </ul>
        </div>
        {done
          ? <Pill tone="ok"><CheckCircle2 />Running hourly</Pill>
          : <div className="flex items-center gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => setSql(v => !v)} aria-expanded={sql}>{sql ? 'Hide SQL' : 'Review SQL'}</Button>
              <Button size="sm" variant="primary" onClick={() => s.act('schedule-check')}>Approve</Button>
            </div>}
      </div>
      <Expand open={sql && !done}><div className="pt-3"><QueryBlock q={SCHEDULED_CHECK} file="check_merchant_category.sql" className="bg-card" /></div></Expand>
    </div>
  )
}

function FollowUp({ who, what, tag }: { who: string; what: string; tag: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div><div className="text-[14px] text-foreground">{what}</div><div className="text-[12.5px] text-muted-foreground">{who}</div></div>
      <Pill tone={tag === 'Scheduled' ? 'ok' : tag.startsWith('Needs') ? 'warn' : 'neutral'}>{tag}</Pill>
    </li>
  )
}

const KIND_LABEL = { read: 'Read', decision: 'Decision', write: 'Change', note: 'Note' } as const
// What each type of entry means, shown when a row is opened.
const KIND_MEANS = {
  read: 'Read-only. Ran inside Teradata; no data was copied out and nothing was changed.',
  decision: 'A decision by a person. Tera acts on a change only after an approval like this.',
  write: 'A change in production, made only after your approval. It can be undone from the incident.',
  note: 'Recorded for the timeline. Nothing was read or changed.',
} as const
export function AuditTable({ s, tz, compact }: { s: Scenario; tz: TZ; compact?: boolean }) {
  const [open, setOpen] = useState<number | null>(null)
  const list = (
    <div className={cx(!compact && 'px-3 pb-3')}>
      <Table className="text-[14px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-8 p-0"><span className="sr-only">Details</span></TableHead>
            <TableHead className="w-14 text-xs text-muted-foreground">Time</TableHead>
            <TableHead className="w-20 text-xs text-muted-foreground">Who</TableHead>
            <TableHead className="w-20 text-xs text-muted-foreground">Type</TableHead>
            <TableHead className="text-xs text-muted-foreground">What happened</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {s.audit.map(a => {
            const isOpen = open === a.id
            const toggle = () => setOpen(isOpen ? null : a.id)
            return (
            <Fragment key={a.id}>
            <TableRow className={cx('cursor-pointer', isOpen && 'bg-muted/40 hover:bg-muted/40')} onClick={toggle}>
              <TableCell className="py-2 pr-0 pl-2 align-top">
                <button onClick={e => { e.stopPropagation(); toggle() }} aria-expanded={isOpen} aria-controls={`audit-${a.id}`} aria-label={isOpen ? 'Hide details' : 'Show details'}
                  className="grid size-5 place-items-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                  <ChevronRight className={cx('size-4 transition-transform duration-200', isOpen && 'rotate-90')} />
                </button>
              </TableCell>
              <TableCell className="py-2 align-top font-mono text-[12.5px] text-muted-foreground">{fmt(clockDate(a.at), tz, false)}</TableCell>
              <TableCell className="py-2 align-top">
                <span className={cx('text-xs font-medium', a.actor === 'Maya' ? 'text-warn' : a.actor === 'Agent' ? 'text-agent' : 'text-muted-foreground')}>{a.actor === 'Agent' ? 'Tera' : a.actor === 'Maya' ? 'You' : a.actor}</span>
              </TableCell>
              <TableCell className="py-2 align-top">
                <Pill tone={a.kind === 'write' ? 'ok' : a.kind === 'decision' ? 'warn' : 'neutral'}>{KIND_LABEL[a.kind]}</Pill>
              </TableCell>
              <TableCell className="py-2 whitespace-normal text-foreground">{a.text}</TableCell>
            </TableRow>
            {isOpen && (
              <TableRow id={`audit-${a.id}`} className="bg-muted/40 hover:bg-muted/40">
                <TableCell />
                <TableCell colSpan={4} className="pt-0 pb-3 whitespace-normal">
                  <div className="space-y-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
                    {a.detail && <p className="text-foreground">{a.detail}</p>}
                    <p>{KIND_MEANS[a.kind]}</p>
                    <p>{fmt(clockDate(a.at), tz)} {tz} · {a.actor === 'Agent' ? 'Tera (AI agent)' : a.actor === 'Maya' ? 'You (Maya, model owner)' : a.actor === 'Ravi' ? 'Ravi (MLOps)' : 'Monitoring system'}</p>
                  </div>
                  {a.spot && (
                    <Button size="sm" variant="secondary" className="mt-2.5 h-8 text-[13.5px]" onClick={() => s.act('show', a.spot)}><Eye />Show in the incident</Button>
                  )}
                </TableCell>
              </TableRow>
            )}
            </Fragment>
          )})}
        </TableBody>
      </Table>
    </div>
  )
  if (compact) return list
  return (
    <Card>
      <div className="pt-2">{list}</div>
    </Card>
  )
}

// Every query behind the findings, in the order the evidence lists them, ready to re-run.
function allQueries(s: Scenario) {
  const seen = new Set<string>()
  const parts = ['-- INC-2041 · fraud-score-v4.2 · queries Tera ran (all read-only, inside Teradata)', '']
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
    `AUDIT ENTRIES: ${s.audit.length} · drafted by Tera, the investigation agent · reviewed by the owner`,
  ].join('\n')
  const queries = allQueries(s)
  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-[680px]">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><FileText size={16} />Incident report · draft</DialogTitle></DialogHeader>
        <pre className="max-h-[60vh] overflow-y-auto rounded-md border bg-muted px-4 py-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-foreground">{text}</pre>
        <DialogFooter>
          <Button variant="ghost" className="sm:mr-auto" onClick={() => download('INC-2041-queries.sql', queries)}><Database />Download SQL</Button>
          <Button variant="secondary" onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) }}><Copy />{copied ? 'Copied' : 'Copy'}</Button>
          <Button variant="primary" onClick={() => { const b = new Blob([text], { type: 'text/plain' }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'INC-2041-report.txt'; a.click() }}><Download />Download report</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
