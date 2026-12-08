import { useState } from 'react'
import { HOURS, PRECISION, type Evidence } from '../data'
import type { MsgCard, Scenario } from '../engine'
import { Expand, SOURCE_LABEL, SourceIcon, cx } from '../ui'
import { FnChip, QueryBlock } from './Query'

// Data the assistant shows inside the conversation, so Maya never has to leave the chat to see it.
export function ChatCard({ card, s }: { card: MsgCard; s: Scenario }) {
  const shell = 'overflow-hidden rounded-lg bg-card ring-1 ring-border'
  if (card.kind === 'trend') return <div className={shell}><Trend /></div>
  if (card.kind === 'options') return <div className={shell}><Options s={s} /></div>
  const cause = s.causes.find(c => c.id === card.cause)
  if (!cause) return null
  return (
    <div className={shell}>
      <div className="flex items-baseline justify-between gap-3 px-3 pt-2.5 pb-1">
        <span className="text-[13px] font-medium text-foreground">{cause.title}</span>
        <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{cause.confidence}% sure</span>
      </div>
      <ul className="divide-y">{cause.evidence.map((e, i) => <EvidenceLine key={i} e={e} file={`INC-2041-${cause.id}-${i + 1}.sql`} />)}</ul>
    </div>
  )
}

function EvidenceLine({ e, file }: { e: Evidence; file: string }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="px-3 py-2">
      <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground"><SourceIcon id={e.source} size={11} />{SOURCE_LABEL[e.source]}</div>
      <p className="mt-0.5 text-[13.5px] leading-snug text-foreground">{e.finding}</p>
      {e.q && (
        <div className="mt-1 flex items-center gap-2.5">
          <FnChip fn={e.q.fn} />
          <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="text-[12.5px] font-medium text-primary hover:underline">{open ? 'Hide query' : 'See the query'}</button>
        </div>
      )}
      {e.q && <Expand open={open}><div className="pt-2"><QueryBlock q={e.q} file={file} /></div></Expand>}
    </li>
  )
}

// Precision over the weekend: one line, the alert level, the two numbers that matter.
function Trend() {
  const W = 280, H = 64, lo = 80, hi = 93
  const x = (i: number) => (i / (HOURS - 1)) * W
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H
  const d = PRECISION.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  return (
    <div className="px-3 pt-2.5 pb-2">
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="font-medium text-foreground">Precision, Fri 12:00 – Mon 10:00</span>
        <span className="tabular-nums text-muted-foreground">91.1% → <b className="font-semibold text-bad">83.0%</b></span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-16 w-full overflow-visible" role="img" aria-label="Precision fell from 91.1% to 83.0%, starting Saturday 02:10">
        <line x1={0} x2={W} y1={y(85)} y2={y(85)} stroke="var(--bad)" strokeOpacity={0.45} strokeDasharray="3 4" />
        <line x1={x(14)} x2={x(14)} y1={0} y2={H} stroke="var(--foreground)" strokeOpacity={0.25} />
        <path d={d} fill="none" stroke="var(--chart-1)" strokeWidth={2} strokeLinejoin="round" />
      </svg>
      <div className="mt-1 flex justify-between text-[12px] text-muted-foreground">
        <span>Fri</span><span>Pipeline update, Sat 02:00</span><span>Mon</span>
      </div>
      <p className="mt-1 text-[12px] text-muted-foreground"><span aria-hidden className="text-bad">- -</span> Alert level 85%</p>
    </div>
  )
}

function Options({ s }: { s: Scenario }) {
  const locked = s.stage !== 'decision'
  return (
    <div className="p-1.5">
      <div role="radiogroup" aria-label="Fix options">
        {s.options.map(o => {
          const sel = s.chosen === o.id
          return (
            <button key={o.id} role="radio" aria-checked={sel} disabled={locked} onClick={() => s.setChosen(o.id)}
              className={cx('flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left', sel ? 'bg-primary/[0.07]' : 'hover:bg-muted/70', locked && !sel && 'opacity-60')}>
              <span className={cx('grid size-3.5 shrink-0 place-items-center rounded-full ring-1', sel ? 'bg-primary ring-primary' : 'ring-line2')}>
                {sel && <span className="size-1.5 rounded-full bg-primary-foreground" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cx('block text-[13.5px] leading-snug', sel ? 'font-semibold text-foreground' : 'text-ink2')}>{o.title}</span>
                <span className="text-[12px] text-muted-foreground">{o.risk} risk{o.id === s.recommended && <span className="font-medium text-agent"> · Recommended</span>}</span>
              </span>
              <span className="shrink-0 text-right text-[13px] tabular-nums text-foreground">≈{o.precision.toFixed(1)}%</span>
            </button>
          )
        })}
      </div>
      <p className="px-2 pt-1 pb-1.5 text-[12px] text-muted-foreground">≈ precision, estimated by replaying the last 56 hours of traffic</p>
      {!locked && (
        <button type="button" onClick={() => s.act('approve-request')}
          className="w-full rounded-md bg-primary px-3 py-1.5 text-[13.5px] font-medium text-primary-foreground hover:bg-primary/90">Review and approve</button>
      )}
    </div>
  )
}
