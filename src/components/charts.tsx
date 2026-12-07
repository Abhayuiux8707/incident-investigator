// shadcn charts (Recharts + ChartContainer) used across the incident page.
import { useId } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceArea, ReferenceDot, ReferenceLine, XAxis, YAxis } from 'recharts'
import { BASE_RECALL, FEATURE_DRIFT, PRECISION, type RemediationOption } from '../data'
import { cx } from '../ui'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'

const tickProps = { tickLine: false, axisLine: false, tickMargin: 6 } as const

function Fill({ id, color, from = 0.28, to = 0.02 }: { id: string; color: string; from?: number; to?: number }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="5%" stopColor={color} stopOpacity={from} />
      <stop offset="95%" stopColor={color} stopOpacity={to} />
    </linearGradient>
  )
}

// ------------------------------------------------------------------ precision sparkline (stat tile)
// The normal past in grey, the drop in red with a soft wash.
const SPARK = PRECISION.map((v, h) => ({ h, past: h <= 14 ? v : null, drop: h >= 14 ? v : null }))
const sparkConfig = { past: { label: 'Before', color: 'var(--chart-muted)' }, drop: { label: 'Precision', color: 'var(--bad)' } } satisfies ChartConfig

export function PrecisionSparkline() {
  const id = useId().replace(/:/g, '')
  const last = PRECISION.length - 1
  return (
    <ChartContainer config={sparkConfig} className="aspect-auto h-10 w-28 shrink-0" aria-hidden>
      <AreaChart data={SPARK} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
        <defs><Fill id={`sp-${id}`} color="var(--color-drop)" from={0.25} to={0} /></defs>
        <XAxis dataKey="h" type="number" domain={[0, last]} hide />
        <YAxis domain={[82, 93]} hide />
        <Area dataKey="past" type="monotone" stroke="var(--color-past)" strokeWidth={2} fill="none" dot={false} isAnimationActive={false} />
        <Area dataKey="drop" type="monotone" stroke="var(--color-drop)" strokeWidth={2} fill={`url(#sp-${id})`} dot={false} animationDuration={900} />
        <ReferenceDot x={last} y={PRECISION[last]} r={3.5} fill="var(--color-drop)" stroke="var(--card)" strokeWidth={2} />
      </AreaChart>
    </ChartContainer>
  )
}

// ------------------------------------------------------------------ drift per model input (bar chart)
const driftConfig = { psi: { label: 'Drift score', color: 'var(--chart-muted)' }, hot: { label: 'Big change', color: 'var(--chart-2)' } } satisfies ChartConfig

export function DriftBars({ ready }: { ready: boolean }) {
  const data = FEATURE_DRIFT.map(f => ({ name: f.name, psi: ready ? f.psi : 0.004, hot: f.psi > 0.25 }))
  return (
    <ChartContainer config={driftConfig} className="aspect-auto h-full min-h-[188px] w-full flex-1"
      aria-label="Only merchant category changed (drift 0.41). The other 41 inputs stayed below 0.10.">
      <BarChart data={data} margin={{ top: 18, right: 4, left: 0, bottom: 0 }} barCategoryGap="18%" accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" hide />
        <YAxis width={42} domain={[0, 0.45]} ticks={[0, 0.1, 0.25, 0.4]} interval={0} {...tickProps} tickFormatter={v => (v === 0 ? '0' : v.toFixed(2))} />
        <ReferenceLine y={0.25} stroke="var(--bad)" strokeOpacity={0.5} strokeDasharray="3 4"
          label={{ value: 'Big change above 0.25', position: 'insideTopRight', offset: 6, className: 'fill-muted-foreground text-[11px]' }} />
        {ready && (
          <ChartTooltip cursor={{ fill: 'var(--muted)', fillOpacity: 0.6 }}
            content={<ChartTooltipContent indicator="line" labelClassName="font-mono" formatter={(v, _n, item) => (
              <div className="flex w-full items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-muted-foreground"><i className="h-2.5 w-1 rounded-[2px]" style={{ background: (item.payload as { hot: boolean }).hot ? 'var(--chart-2)' : 'var(--muted-foreground)' }} />Drift score</span>
                <span className="font-mono font-medium tabular-nums text-foreground">{Number(v).toFixed(3)}</span>
              </div>
            )} />} />
        )}
        <Bar dataKey="psi" radius={[4, 4, 0, 0]} maxBarSize={14} animationDuration={700}>
          {data.map(d => <Cell key={d.name} fill={d.hot ? 'var(--color-hot)' : 'var(--color-psi)'} />)}
          {ready && (
            <LabelList dataKey="name" content={(p) => {
              const { x, y, width, index } = p as { x: number; y: number; width: number; index: number }
              if (index !== 0) return null
              const lx = x + width + 8
              return (
                <g className="pointer-events-none">
                  <line x1={lx} x2={lx + 14} y1={y + 4} y2={y + 4} stroke="var(--muted-foreground)" strokeOpacity={0.6} />
                  <text x={lx + 20} y={y + 8} className="fill-foreground text-[12px] font-semibold">Merchant category <tspan className="fill-muted-foreground font-normal">· 0.41</tspan></text>
                  <text x={lx + 20} y={y + 24} className="fill-muted-foreground text-[11px]">The other 41 inputs all stayed below 0.10</text>
                </g>
              )
            }} />
          )}
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

// ------------------------------------------------------------------ fix options: one comparison, one row per option
// Each row is a radio. Every number sits directly on top of its own bar, so it is never unclear
// which value belongs to which bar. The small tick on each track is the level before the drop.
function Meter({ v, domain, base, color, dim, warn }: { v: number; domain: [number, number]; base: number; color: string; dim: boolean; warn?: boolean }) {
  const pct = (x: number) => `${Math.min(100, Math.max(0, ((x - domain[0]) / (domain[1] - domain[0])) * 100))}%`
  return (
    <span className="block min-w-0">
      <span className={cx('flex items-center gap-1 text-[13px] font-semibold tabular-nums', warn ? 'text-bad' : dim ? 'text-muted-foreground' : 'text-foreground')}>
        {warn && <AlertTriangle size={12} aria-hidden />}{v.toFixed(1)}%
      </span>
      <span className="relative mt-1.5 block h-1.5 rounded-full bg-muted">
        <span className="meter-fill absolute inset-y-0 left-0 rounded-full" style={{ width: pct(v), background: color, opacity: dim ? 0.35 : 1 }} />
        <span aria-hidden className="absolute -top-[3px] -bottom-[3px] w-0.5 -translate-x-1/2 rounded-full bg-foreground/70" style={{ left: pct(base) }} />
      </span>
    </span>
  )
}

export function OptionsCompare({ options, chosen, recommended, disabled, onChoose }: { options: RemediationOption[]; chosen: string | null; recommended: string; disabled: boolean; onChoose: (id: string) => void }) {
  // Narrow cards drop the bars and read the two numbers as text under each option.
  const col = '@2xl:grid @2xl:grid-cols-[minmax(200px,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] @2xl:gap-x-8'
  return (
    <div className="px-3 pb-4 @xl:px-4">
      <div className={cx('mb-1 hidden px-3 text-[12px] font-medium text-muted-foreground', col)}>
        <span>Option</span>
        <span>Precision <span className="font-normal">· fewer false alarms</span></span>
        <span>Fraud caught</span>
      </div>
      <ul role="radiogroup" aria-label="Fix options">
        {options.map(o => {
          const sel = o.id === chosen
          const dim = !!chosen && !sel
          const low = o.recall < BASE_RECALL - 1
          return (
            <li key={o.id}>
              <button role="radio" aria-checked={sel} disabled={disabled} onClick={() => onChoose(o.id)}
                aria-label={`${o.title}. Precision ${o.precision}%, fraud caught ${o.recall}%, ${o.risk.toLowerCase()} risk${o.id === recommended ? ', recommended' : ''}`}
                className={cx('block w-full items-center rounded-lg px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', col,
                  sel ? 'bg-primary/[0.07]' : 'hover:bg-muted/70', disabled && !sel && 'opacity-60')}>
                <span className="flex min-w-0 items-start gap-2.5">
                  <span className={cx('mt-[3px] grid size-3.5 shrink-0 place-items-center rounded-full ring-1', sel ? 'bg-primary ring-primary' : 'ring-line2')}>
                    {sel && <span className="size-1.5 rounded-full bg-primary-foreground" />}
                  </span>
                  <span className="min-w-0">
                    <span className={cx('block text-[13px] leading-snug', sel ? 'font-semibold text-foreground' : 'font-medium text-ink2')}>{o.title}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                      <span className={cx(o.risk === 'High' && 'text-bad')}>{o.risk} risk</span>
                      {o.id === recommended && <><span aria-hidden>·</span><span className="font-medium text-agent">Recommended</span></>}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-x-3 text-[12px] tabular-nums text-ink2 @2xl:hidden">
                      <span>Precision <b className="font-medium text-foreground">{o.precision.toFixed(1)}%</b></span>
                      <span className={cx(low && 'text-bad')}>Fraud caught <b className={cx('font-medium', low ? 'text-bad' : 'text-foreground')}>{o.recall.toFixed(1)}%</b></span>
                    </span>
                  </span>
                </span>
                <span className="hidden @2xl:block"><Meter v={o.precision} domain={[80, 92]} base={91.1} color="var(--chart-1)" dim={dim} /></span>
                <span className="hidden @2xl:block"><Meter v={o.recall} domain={[70, 80]} base={BASE_RECALL} color="var(--chart-3)" dim={dim} warn={low} /></span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 hidden items-center gap-2 px-3 text-[12px] text-muted-foreground @2xl:flex">
        <span aria-hidden className="inline-block h-3 w-0.5 rounded-full bg-foreground/70" />Level before the problem started: precision 91.1%, fraud caught {BASE_RECALL}%
      </p>
    </div>
  )
}

// ------------------------------------------------------------------ recovery after the change
const N_REC = 14
export function RecoveryArea({ points, target, bad }: { points: number[]; target: number; bad: boolean }) {
  const id = useId().replace(/:/g, '')
  const data = Array.from({ length: N_REC }, (_, i) => ({ i, v: points[i] ?? null }))
  const lastI = points.length - 1
  const config = { v: { label: 'Precision', color: bad ? 'var(--bad)' : 'var(--ok)' } } satisfies ChartConfig
  const mins = (i: number) => Math.round((i * 120) / (N_REC - 1))
  return (
    <div className="px-3 pb-4 sm:px-4">
      <ChartContainer config={config} className="aspect-auto h-[224px] w-full" aria-label={`Precision after the change: ${points.at(-1)?.toFixed(1) ?? 'pending'}%`}>
        <AreaChart data={data} margin={{ top: 22, right: 56, left: 0, bottom: 0 }} accessibilityLayer>
          <defs><Fill id={`rc-${id}`} color="var(--color-v)" from={0.26} to={0.02} /></defs>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="i" type="number" domain={[0, N_REC - 1]} ticks={[0, 6.5, 13]} interval={0} {...tickProps} tickMargin={8}
            tick={({ x, y, payload, index }) => (
              <text x={x} y={Number(y) + 12} textAnchor={index === 0 ? 'start' : index === 2 ? 'end' : 'middle'} className="fill-muted-foreground text-[12px]">
                {payload.value === 0 ? 'Change applied' : payload.value === 13 ? '+2 hours' : '+1 hour'}
              </text>
            )} />
          <YAxis width={44} domain={[80, 94]} ticks={[82, 86, 90, 94]} allowDataOverflow {...tickProps} tickFormatter={v => `${v}%`} />
          <ReferenceArea y1={target - 0.5} y2={target + 0.5} fill="var(--primary)" fillOpacity={0.08} strokeOpacity={0}
            label={{ value: `Expected ${target.toFixed(1)}% ± 0.5`, position: 'insideTopLeft', offset: 8, dy: -18, className: 'fill-muted-foreground text-[11px]' }} />
          <ReferenceLine y={target} stroke="var(--primary)" strokeOpacity={0.7} strokeDasharray="4 4" />
          <ReferenceLine y={85} stroke="var(--bad)" strokeOpacity={0.45} strokeDasharray="3 4"
            label={{ value: 'Alert below 85%', position: 'insideBottomRight', offset: 6, className: 'fill-muted-foreground text-[11px]' }} />
          <ChartTooltip cursor={{ stroke: 'var(--foreground)', strokeOpacity: 0.2 }}
            content={<ChartTooltipContent indicator="line" labelFormatter={(_, pl) => {
              const i = (pl?.[0]?.payload as { i: number } | undefined)?.i ?? 0
              return i === 0 ? 'When the change was applied' : `${mins(i)} min after the change`
            }} formatter={(v) => (
              <div className="flex w-full items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-muted-foreground"><i className="h-2.5 w-1 rounded-[2px] bg-(--color-v)" />Precision</span>
                <span className="font-mono font-medium tabular-nums text-foreground">{Number(v).toFixed(1)}%</span>
              </div>
            )} />} />
          <Area dataKey="v" type="monotone" stroke="var(--color-v)" strokeWidth={2} fill={`url(#rc-${id})`} dot={false} connectNulls={false}
            animationDuration={500} activeDot={{ r: 4.5, fill: 'var(--color-v)', stroke: 'var(--card)', strokeWidth: 2 }} />
          {lastI >= 0 && (
            <ReferenceDot x={lastI} y={points[lastI]} r={4.5} fill="var(--color-v)" stroke="var(--card)" strokeWidth={2}
              label={{ value: `${points[lastI].toFixed(1)}%`, position: 'right', offset: 10, className: 'fill-foreground text-[12px] font-semibold tabular-nums' }} />
          )}
        </AreaChart>
      </ChartContainer>
    </div>
  )
}
