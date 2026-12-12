import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, CheckCircle2, ChevronDown, Clock3, Database, Eye, HelpCircle, Loader2, Lock, Minus, RotateCcw, Target } from 'lucide-react'
import { SOURCES, SOURCE_ORDER, SOURCE_STEPS, type Cause, type CauseId, type Evidence, type SourceId, type SourceStatus } from '../data'
import type { Scenario } from '../engine'
import { FnChip, QueryBlock } from './Query'
import { EXPAND, Card, CardHeader, Pill, SOURCE_LABEL, STATUS_META, SourceIcon, cx } from '../ui'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export function Causes({ s }: { s: Scenario }) {
  const sorted = [...s.causes].sort((a, b) => b.confidence - a.confidence)
  const openId = s.revealed ? s.focusCause : null
  const [menu, setMenu] = useState<CauseId | null>(null)
  const prev = useRef<Record<string, number>>({})
  const [deltas, setDeltas] = useState<Record<string, number>>({})

  useEffect(() => {
    const h = (e: Event) => { s.clearSpot(); setMenu((e as CustomEvent).detail as CauseId) }
    window.addEventListener('open-challenge', h)
    return () => window.removeEventListener('open-challenge', h)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!s.revealed) { prev.current = {}; return }
    const d: Record<string, number> = {}
    s.causes.forEach(c => { const p = prev.current[c.id]; if (p !== undefined && p !== c.confidence) d[c.id] = c.confidence - p; prev.current[c.id] = c.confidence })
    if (Object.keys(d).length) { setDeltas(d); const t = setTimeout(() => setDeltas({}), 9000); return () => clearTimeout(t) }
  }, [s.causes, s.revealed])

  const notes = (c: Cause): string[] => {
    const n: string[] = []
    if (c.id === 'infra' && s.flags.challenged) n.push('Checked again at your request')
    if (c.id === 'infra' && s.flags.ravi === 'replied') n.push('Ravi replied')
    if (c.id === 'promotion' && s.flags.context) n.push('Includes your input')
    if (s.flags.disputed.includes(c.id)) n.push('Checked again at your request')
    return n
  }
  const canChallenge = s.revealed && s.stage === 'findings' && !s.busy

  return (
    <Card>
      <CardHeader
        icon={<Target size={15} />}
        title="Possible causes"
        subtitle={s.revealed ? 'Ranked by how strongly the evidence supports each one. Disagree? Say so on the row.' : 'Ranking as the sources respond'}
      />
      <ul className="px-2 pb-2" data-spot="matrix">
        {sorted.map((c, i) => (
          <motion.li layout key={c.id} transition={{ type: 'spring', stiffness: 380, damping: 34 }} data-spot={`cause-${c.id}`}
            onMouseEnter={() => s.setHighlight(c.id)} onMouseLeave={() => s.setHighlight(null)}
            className={cx('group relative rounded-md transition-colors', openId === c.id ? 'bg-muted' : 'hover:bg-muted/60')}>
            <div className="grid grid-cols-[22px_minmax(0,1fr)_20px] items-center gap-x-3 gap-y-2 px-3 py-3 @2xl:grid-cols-[22px_minmax(0,1fr)_auto_auto_150px_20px]">
              <span className="font-mono text-[12px] text-muted-foreground">{s.revealed ? i + 1 : '·'}</span>
              <button onClick={() => s.setFocusCause(openId === c.id ? ('__none' as CauseId) : c.id)} aria-expanded={openId === c.id} className="min-w-0 text-left">
                <span className={cx('block truncate text-[15px] font-medium', c.status === 'ruled-out' ? 'text-muted-foreground' : 'text-foreground')}>{c.title}</span>
                <span className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">{c.type}{notes(c).map(n => <span key={n} className="text-warn">· {n}</span>)}</span>
              </button>
              <div className="order-last col-span-3 flex flex-wrap items-center gap-x-3 gap-y-2 pl-[34px] @2xl:contents">
              <DropdownMenu open={menu === c.id} onOpenChange={o => setMenu(o ? c.id : null)}>
                <DropdownMenuTrigger asChild>
                  <button disabled={!canChallenge}
                    className={cx('rounded-sm border bg-card px-2 py-0.5 text-[12.5px] text-ink2 transition hover:border-line2 hover:text-foreground disabled:hidden',
                      menu === c.id || openId === c.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100')}>
                    {i === 0 ? 'I disagree' : 'I think it’s this'}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-[min(320px,calc(100vw-24px))]">
                  <DropdownMenuLabel className="text-[13px] text-muted-foreground">{i === 0 ? 'What do you think it is instead?' : 'Tell Tera'}</DropdownMenuLabel>
                  {(i === 0 ? sorted.slice(1) : [c]).map(o => (
                    <DropdownMenuItem key={o.id} onSelect={() => s.act('challenge-cause', o.id)} className="justify-between text-[14px]">
                      <span>{o.title}</span><span className="font-mono text-[12px] text-muted-foreground">{o.confidence}%</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => s.act('context')} className="text-[14px]">I know something the sources don’t</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Pill tone={STATUS_META[c.status].tone}>
                {c.status === 'checking' && <Loader2 className="animate-spin" />}
                {STATUS_META[c.status].label}
              </Pill>
              <ConfidenceBar value={c.confidence} status={c.status} delta={deltas[c.id]} />
              </div>
              <button type="button" aria-label={openId === c.id ? 'Collapse' : 'Expand'} onClick={() => s.setFocusCause(openId === c.id ? ('__none' as CauseId) : c.id)} className="grid size-6 place-items-center rounded-md text-muted-foreground transition hover:bg-background hover:text-foreground">
                <ChevronDown size={14} className={cx('transition-transform', openId === c.id && 'rotate-180')} />
              </button>
            </div>
            <AnimatePresence initial={false}>
              {openId === c.id && s.revealed && (
                <motion.div {...EXPAND} className="overflow-hidden">
                  <CauseDetail c={c} s={s} />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.li>
        ))}
      </ul>
    </Card>
  )
}

function ConfidenceBar({ value, status, delta }: { value: number; status: Cause['status']; delta?: number }) {
  const color = status === 'supported' ? 'bg-ok' : status === 'unverified' || status === 'not-checked' ? 'bg-warn' : status === 'partial' ? 'bg-info' : 'bg-chart-muted'
  return (
    <div className="relative flex min-w-[96px] flex-1 items-center gap-2 @2xl:flex-none" aria-label={`${value}% sure`}>
      <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        {status === 'checking'
          ? <div className="shimmer absolute inset-0" />
          : <motion.div className={cx('h-full rounded-full', color)} initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />}
      </div>
      <motion.span key={value} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="w-9 text-right font-mono text-[13px] text-foreground">
        {status === 'checking' ? '—' : `${value}%`}
      </motion.span>
      <AnimatePresence>
        {delta !== undefined && (
          <motion.span initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
            className={cx('absolute -top-3 -right-1 rounded-sm px-1 font-mono text-[11px]', delta > 0 ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad')}>
            {delta > 0 ? '▲' : '▼'}{Math.abs(delta)}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

// One home for the evidence and the confidence maths: each piece of evidence shows how many
// points it moved the confidence, and the line underneath adds them up.
function CauseDetail({ c, s }: { c: Cause; s: Scenario }) {
  const prior = Math.round(100 / s.causes.length)
  const deltas = c.evidence.map(e => Math.round((e.direction === 'supports' ? 1 : e.direction === 'weakens' ? -1 : 0) * e.weight * 22))
  const sum = deltas.reduce((a, d) => a + d, 0)
  const norm = c.confidence - prior - sum
  const sign = (d: number) => `${d >= 0 ? '+' : '−'}${Math.abs(d)}`
  return (
    <div className="space-y-4 px-3 pt-1 pb-4 @2xl:pl-[46px]">
      <p className="max-w-[70ch] text-[15px] leading-relaxed text-ink2">{c.summary}</p>

      {c.evidence.length > 0 ? (
        <div data-spot="breakdown">
          <div className="mb-2 text-[13px] font-medium text-muted-foreground">Evidence, and how much each piece moved the confidence</div>
          <ul className="divide-y overflow-hidden rounded-md bg-card ring-1 ring-border">
            {c.evidence.map((e, i) => <EvidenceRow key={i} e={e} delta={deltas[i]} causeId={c.id} />)}
          </ul>
          <p className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-muted-foreground tabular-nums">
            <span>Starts at {prior}% ({s.causes.length} causes, equally likely)</span>
            <span aria-hidden>·</span><span>evidence {sign(sum)}</span>
            {norm !== 0 && <><span aria-hidden>·</span><span>weighed against the other causes {sign(norm)}</span></>}
            <span aria-hidden>=</span><span className="font-semibold text-foreground">{c.confidence}% sure</span>
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-md bg-warn-soft px-3 py-2.5 text-[13.5px] text-warn">
          <Lock size={13} />No evidence yet: the source couldn’t be read.
        </div>
      )}

      {c.wouldChange && (
        <div className="flex gap-2.5 rounded-md bg-muted/70 px-3 py-2.5">
          <HelpCircle size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
          <div>
            <div className="text-[13px] font-medium text-foreground">What would prove this wrong</div>
            <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink2">{c.wouldChange}</p>
          </div>
        </div>
      )}
    </div>
  )
}

function EvidenceRow({ e, delta, causeId }: { e: Evidence; delta: number; causeId: CauseId }) {
  const [open, setOpen] = useState<'raw' | 'sql' | null>(null)
  const tone = delta > 0 ? 'text-ok' : delta < 0 ? 'text-bad' : 'text-muted-foreground'
  const toggle = (k: 'raw' | 'sql') => setOpen(o => (o === k ? null : k))
  const link = 'whitespace-nowrap rounded-sm text-[12.5px] font-medium text-primary hover:underline'
  return (
    <li className="px-3 py-2.5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 @2xl:grid-cols-[124px_minmax(0,1fr)_auto]">
        <span className="col-span-2 flex items-center gap-1.5 text-[13px] text-muted-foreground @2xl:col-span-1 @2xl:pt-px"><SourceIcon id={e.source} size={12} />{SOURCE_LABEL[e.source]}</span>
        <div className="min-w-0">
          <p className="text-[13.5px] leading-relaxed text-foreground">{e.finding}</p>
          {(e.q || e.detail) && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              {e.q && <FnChip fn={e.q.fn} />}
              {e.detail && <button type="button" onClick={() => toggle('raw')} aria-expanded={open === 'raw'} className={link}>{open === 'raw' ? 'Hide raw data' : 'Raw data'}</button>}
              {e.q && <button type="button" onClick={() => toggle('sql')} aria-expanded={open === 'sql'} className={link}>{open === 'sql' ? 'Hide query' : 'See the query'}</button>}
            </div>
          )}
        </div>
        <span className={cx('text-right text-[13.5px] font-semibold tabular-nums', tone)} aria-label={`${delta >= 0 ? 'adds' : 'removes'} ${Math.abs(delta)} points`}>
          {delta === 0 ? '±0' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`}
        </span>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key={open} {...EXPAND}
            className="overflow-hidden @2xl:ml-[140px]">
            <div className="pt-2">
              {open === 'raw' && e.detail && (
                <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-[12px] leading-relaxed text-ink2">
                  {e.detail.lines.map((l, i) => <div key={i} className={cx((l.includes('WARN') || l.includes('severe') || l.includes('0.68')) && 'text-warn')}>{l}</div>)}
                </pre>
              )}
              {open === 'sql' && e.q && <QueryBlock q={e.q} file={`INC-2041-${causeId}-${e.source}.sql`} />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}

const SCOPE: Record<string, string> = {
  monitoring: 'Precision, traffic and server speed, last 14 days',
  registry: 'Model version, threshold and settings',
  featureStore: 'All 42 model inputs against training data',
  infraLog: 'Server and library changes, Sat 00:00–04:00',
  pipelineLogs: 'Data updates and warnings, Sat 00:00–04:00',
}

// Where Tera looked. The findings live in the evidence; this card answers
// "what did it read, and what is it blind to?"
export function Coverage({ s, bare }: { s: Scenario; bare?: boolean }) {
  const notChecked = SOURCE_ORDER.filter(id => s.sources[id] === 'timeout' || s.sources[id] === 'denied')
  const read = SOURCE_ORDER.filter(id => s.sources[id] === 'done').length
  const busy = SOURCE_ORDER.some(id => s.sources[id] === 'running' || s.sources[id] === 'queued')
  return (
    <div data-spot="coverage" className="h-full"><Card className={cx('h-full', bare && 'border-0 bg-transparent py-0 shadow-none')}>
      {!bare && <CardHeader icon={<Eye size={15} />} title="Where Tera looked" subtitle="Anything it couldn’t read lowers its confidence"
        right={notChecked.length ? <Pill tone="warn">{notChecked.length} couldn’t be read</Pill> : busy ? <Pill tone="agent"><Loader2 className="animate-spin" />{read} of 5 read</Pill> : null} />}
      <ul className={cx('divide-y pb-3', bare ? 'px-1' : 'px-5')}>
        {SOURCE_ORDER.map(id => <SourceRow key={id} id={id} st={s.sources[id]} />)}
        <li className="flex items-center gap-3 py-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"><SourceIcon id="user" size={14} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-medium text-foreground">Business calendar</div>
            <div className="text-[13px] leading-snug text-muted-foreground">{s.flags.context ? 'You told it about the promotion' : 'Not connected. You may know something it doesn’t.'}</div>
          </div>
          {s.flags.context ? <CheckCircle2 size={15} className="shrink-0 text-ok" aria-label="Added by you" /> : <Minus size={15} className="shrink-0 text-faint" aria-label="Not connected" />}
        </li>
      </ul>
      <p className={cx('flex items-start gap-2 pb-1 text-[13px] leading-snug text-muted-foreground', bare ? 'px-1' : 'px-5 pb-4')}>
        <Database size={13} className="mt-px shrink-0" />{scannedLine(s)}
      </p>
    </Card></div>
  )
}

// How much Teradata read for this investigation, against what came back to Tera: only summaries.
const ROWS_UNIT: Record<string, number> = { K: 1e3, M: 1e6 }
function scannedLine(s: Scenario) {
  const total = SOURCE_ORDER.filter(id => s.sources[id] === 'done')
    .flatMap(id => SOURCE_STEPS[id])
    .reduce((n, x) => {
      const m = x.rows?.match(/([\d.]+)([KM]?)/)
      return m ? n + parseFloat(m[1]) * (ROWS_UNIT[m[2]] ?? 1) : n
    }, 0)
  if (!total) return 'Every check runs inside Teradata. Only summaries come back.'
  return `Teradata scanned ${(total / 1e6).toFixed(1)}M rows on Tera’s read-only connection. Only summaries came back; no customer rows left it.`
}

function SourceRow({ id, st }: { id: SourceId; st: SourceStatus }) {
  const [open, setOpen] = useState(false)
  const gap = st === 'timeout' || st === 'denied'
  const steps = SOURCE_STEPS[id]
  const canOpen = st === 'done'
  const body = (
    <>
      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"><SourceIcon id={id} size={14} /></span>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-medium text-foreground">{SOURCES[id].name}</div>
        <div className={cx('text-[13px] leading-snug', gap ? 'text-warn' : 'text-muted-foreground')}>
          {st === 'timeout' ? 'Didn’t respond, so it’s left out' : st === 'denied' ? 'No access, so it’s left out' : SCOPE[id]}
        </div>
      </div>
      {canOpen && <span className="hidden shrink-0 text-[12.5px] text-muted-foreground tabular-nums sm:inline">{steps.filter(x => !x.lookup && !x.prep).length} {steps.filter(x => !x.lookup && !x.prep).length === 1 ? 'query' : 'queries'}</span>}
      {st === 'done' && <CheckCircle2 size={15} className="shrink-0 text-ok" aria-label="Read" />}
      {(st === 'running' || st === 'queued') && <Loader2 size={15} className="shrink-0 animate-spin text-agent" aria-label="Reading" />}
      {st === 'timeout' && <Clock3 size={15} className="shrink-0 text-warn" aria-label="Didn’t respond" />}
      {st === 'denied' && <Lock size={15} className="shrink-0 text-warn" aria-label="No access" />}
      {canOpen && <ChevronDown size={14} className={cx('shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />}
    </>
  )
  return (
    <li>
      {canOpen
        ? <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-2.5 text-left hover:bg-muted/60">{body}</button>
        : <div className="flex items-center gap-3 py-2.5">{body}</div>}
      <AnimatePresence initial={false}>
        {open && (
          <motion.ol {...EXPAND}
            className="space-y-2 overflow-hidden pb-3 pl-10" aria-label={`What ran on ${SOURCES[id].name}`}>
            {steps.map((x, i) => (
              <li key={i} className="text-[13px] leading-snug">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {x.lookup
                    ? <span className="inline-flex h-5 items-center gap-1 rounded-md bg-info-soft px-1.5 text-[12px] text-info"><BookOpen size={13} />Guidelines</span>
                    : <FnChip fn={x.fn} />}
                  <span className={x.lookup || x.prep ? 'text-muted-foreground' : 'text-ink2'}>{x.what}</span>
                  <span className="ml-auto text-faint tabular-nums">{x.rows && <>{x.rows} · </>}{(x.ms / 1000).toFixed(1)} s</span>
                </div>
                {x.retried && (
                  <div className="mt-1 flex items-start gap-1.5 text-muted-foreground">
                    <RotateCcw size={13} className="mt-[2px] shrink-0" />{x.retried}
                  </div>
                )}
              </li>
            ))}
          </motion.ol>
        )}
      </AnimatePresence>
    </li>
  )
}
