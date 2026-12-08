import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Layers, LineChart, ZoomOut } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { EVENTS, HOURS, type TimelineEvent, LATENCY, PRECISION, UNKNOWN_RATE, fmt, hourToDate, type TZ } from '../data'
import { Card, CardHeader, cx, useWidth } from '../ui'
import type { Scenario } from '../engine'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'

// One time axis, stacked panels (shadcn area charts): each measure has its own chart and
// its own y-scale, so nothing is drawn against a second axis. The charts share a syncId,
// so the crosshair runs through all of them, and events are reference lines in every panel.
const YW = 44 // y-axis width
const MR = 58 // right margin, room for the end-of-line value
const MT = 10
const LANE = 48
const H_PREC = 190, H_SMALL = 78, H_AXIS = 24
const FULL: [number, number] = [0, HOURS - 1]
const SYNC = 'incident-timeline'
const KIND: Record<string, string> = { business: 'var(--info)', infra: 'var(--muted-foreground)', pipeline: 'var(--foreground)', alert: 'var(--bad)' }

const config = {
  prec: { label: 'Precision', color: 'var(--chart-1)' },
  unk: { label: 'Missing category', color: 'var(--chart-2)' },
  lat: { label: 'Response time', color: 'var(--chart-3)' },
} satisfies ChartConfig

const ROWS = PRECISION.map((p, h) => ({ h, prec: p, unk: UNKNOWN_RATE[h], lat: LATENCY[h] }))
type Row = (typeof ROWS)[number]

function useAnimatedDomain(target: [number, number]) {
  const [d, setD] = useState<[number, number]>(target)
  const cur = useRef(d)
  useEffect(() => {
    const from = cur.current
    if (from[0] === target[0] && from[1] === target[1]) return
    const t0 = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 600)
      const e = 1 - Math.pow(1 - k, 3)
      const nd: [number, number] = [from[0] + (target[0] - from[0]) * e, from[1] + (target[1] - from[1]) * e]
      cur.current = nd; setD(nd)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target[0], target[1]]) // eslint-disable-line
  return d
}

export function Timeline({ s, tz }: { s: Scenario; tz: TZ }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const [showUnknown, setShowUnknown] = useState(true)
  const target = s.focus ?? FULL
  const [d0, d1] = useAnimatedDomain(target)
  const moving = d0 !== target[0] || d1 !== target[1]
  const zoomed = d1 - d0 < HOURS - 2
  const showGap = s.spot?.id === 'onset-gap'
  const showLatency = s.overlay === 'latency'
  const narrow = w < 560
  const compactLabels = w < 780

  const iw = Math.max(0, w - YW - MR)
  const x = (h: number) => YW + ((h - d0) / (d1 - d0 || 1)) * iw
  const inView = (h: number) => h >= d0 - 0.01 && h <= d1 + 0.01

  // only feed the charts what's on screen (plus one point either side so the line runs off the edge)
  const data = useMemo(() => ROWS.filter(r => r.h >= Math.floor(d0) - 1 && r.h <= Math.ceil(d1) + 1), [d0, d1])
  const ticks = zoomed
    ? Array.from({ length: Math.floor(d1) - Math.ceil(d0) + 1 }, (_, i) => Math.ceil(d0) + i).filter(h => h % (narrow ? 4 : 2) === 0)
    : [12, 36, 60]
  const tickLabel = (h: number) => (zoomed ? fmt(hourToDate(h), tz).split(' ').pop()! : fmt(hourToDate(h), tz).split(' ')[0])

  const highlightEvent = EVENTS.find(e => e.linkedCause && e.linkedCause === s.highlight)?.id
  const last = HOURS - 1
  const eventActive = (id: string, h: number) =>
    highlightEvent === id || (hover !== null && Math.abs(hover - h) < 0.6) || (showGap && (id === 'pipe' || id === 'infra'))

  // Event lane: events closer than 16px merge into one marker with one label; labels are
  // placed greedily on two rows so no label overlaps another label or crosses an event line.
  const lane = layoutLane(EVENTS.filter(e => inView(e.h)), x, YW + iw + MR, tz, compactLabels)

  // panels below the main chart; the last one carries the time axis
  const panels: ('unk' | 'lat')[] = [...(showUnknown ? ['unk' as const] : []), ...(showLatency ? ['lat' as const] : [])]
  const axisOn = (p: 'prec' | 'unk' | 'lat') => (panels.length ? panels[panels.length - 1] === p : p === 'prec')

  const xAxis = (p: 'prec' | 'unk' | 'lat') => (
    <XAxis dataKey="h" type="number" domain={[d0, d1]} allowDataOverflow ticks={ticks} interval={0} hide={!axisOn(p)}
      tickLine={false} axisLine={false} tickMargin={8} height={H_AXIS} tickFormatter={tickLabel} />
  )
  const eventLines = EVENTS.filter(e => inView(e.h)).map(ev => {
    const on = eventActive(ev.id, ev.h)
    const dim = highlightEvent && highlightEvent !== ev.id
    return <ReferenceLine key={ev.id} x={ev.h} stroke={KIND[ev.kind]} strokeWidth={on ? 1.5 : 1} strokeOpacity={dim ? 0.12 : on ? 0.9 : 0.35} ifOverflow="discard" />
  })
  const common = { syncId: SYNC, data, accessibilityLayer: true } as const
  const area = (key: 'prec' | 'unk' | 'lat') => (
    <Area dataKey={key} type="monotone" stroke={`var(--color-${key})`} strokeWidth={2} fill={`url(#tl-fill-${key})`}
      isAnimationActive={!moving} animationDuration={900} dot={false}
      activeDot={{ r: 4.5, fill: `var(--color-${key})`, stroke: 'var(--card)', strokeWidth: 2 }} />
  )
  const fills = (
    <defs>
      {(['prec', 'unk', 'lat'] as const).map(k => (
        <linearGradient key={k} id={`tl-fill-${k}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor={`var(--color-${k})`} stopOpacity={k === 'lat' ? 0.18 : 0.28} />
          <stop offset="95%" stopColor={`var(--color-${k})`} stopOpacity={0.02} />
        </linearGradient>
      ))}
    </defs>
  )
  const endLabel = (v: string) => ({ value: v, position: 'right' as const, offset: 10, className: 'fill-foreground text-[13px] font-semibold tabular-nums' })

  return (
    <Card>
      <CardHeader
        icon={<LineChart size={15} />}
        title="Timeline"
        subtitle={<>Precision, with every change that happened, on one time axis · {tz === 'IST' ? 'IST (UTC+5:30)' : 'UTC'}</>}
        right={
          <div className="flex items-center gap-1">
            {zoomed && <Button variant="ghost" size="sm" onClick={() => s.clearSpot()} className="h-8 text-[13px] text-primary"><ZoomOut />Show all</Button>}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 text-[13px]"><Layers />Compare</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="text-[13px] font-normal text-muted-foreground">Show under precision</DropdownMenuLabel>
                <DropdownMenuCheckboxItem checked={showUnknown} onCheckedChange={v => setShowUnknown(!!v)} className="text-[14px]">Missing merchant category</DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem checked={showLatency} onCheckedChange={v => s.setOverlay(v ? 'latency' : null)} className="text-[14px]">Server response time</DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />
      <div className="px-3 pb-4 sm:px-4" data-spot="onset-gap">
        <div ref={ref} className="relative"
          onMouseLeave={() => setHover(null)}
          onMouseMove={e => {
            const r = e.currentTarget.getBoundingClientRect()
            const h = Math.round(d0 + ((e.clientX - r.left - YW) / (iw || 1)) * (d1 - d0))
            setHover(h >= 0 && h < HOURS && h >= d0 - 0.5 && h <= d1 + 0.5 ? h : null)
          }}>

          {/* event lane */}
          <div className="relative" style={{ height: LANE }} aria-label="Changes on the timeline">
            {w > 0 && lane.map(c => {
              const on = c.events.some(e => eventActive(e.id, e.h))
              const dim = highlightEvent && !c.events.some(e => e.id === highlightEvent)
              const top = 4 + c.row * 22
              return (
                <div key={c.key} className="transition-opacity" style={{ opacity: dim ? 0.35 : 1 }}>
                  {c.events.map(e => (
                    <span key={e.id} className="absolute w-px" style={{ left: x(e.h), top: top + 5, bottom: 0, background: KIND[e.kind], opacity: on ? 0.9 : 0.4 }} />
                  ))}
                  {c.events.map(e => (
                    <span key={e.id + 'd'} title={`${e.label} · ${fmt(hourToDate(e.h), tz)}`} className={cx('absolute size-2.5 -translate-x-1/2 rounded-full ring-2 ring-card transition-transform', on && 'scale-125')}
                      style={{ left: x(e.h), top, background: KIND[e.kind] }} />
                  ))}
                  <span className={cx('absolute whitespace-nowrap text-[12.5px] leading-none', on ? 'font-semibold text-foreground' : 'font-medium text-ink2')}
                    style={c.flip ? { right: `calc(100% - ${c.x - 10}px)`, top: top - 1 } : { left: c.x + 10, top: top - 1 }}>{c.label}</span>
                </div>
              )
            })}
          </div>

          {/* ── precision ── */}
          <div className="relative" data-spot={showLatency ? undefined : 'latency'}>
            <ChartContainer config={config} className="aspect-auto w-full" style={{ height: H_PREC + (axisOn('prec') ? H_AXIS : 0) }}
              aria-label="Precision fell from 91% to 83% starting Saturday 02:10, ten minutes after the pipeline update.">
              <AreaChart {...common} margin={{ top: MT, right: MR, left: 0, bottom: 0 }}>
                {fills}
                <CartesianGrid vertical={false} />
                {xAxis('prec')}
                <YAxis width={YW} domain={[80, 94]} ticks={[82, 86, 90, 94]} allowDataOverflow tickLine={false} axisLine={false} tickMargin={6} tickFormatter={v => `${v}%`} />
                <ReferenceLine y={85} stroke="var(--bad)" strokeOpacity={0.55} strokeDasharray="3 4"
                  label={{ value: 'Alert below 85%', position: 'insideBottomRight', offset: 6, className: 'fill-muted-foreground text-[12px]' }} />
                {eventLines}
                <ChartTooltip cursor={{ stroke: 'var(--foreground)', strokeOpacity: 0.2 }} isAnimationActive={false} wrapperStyle={{ zIndex: 30 }}
                  content={(p: TooltipContentProps<ValueType, NameType>) => (
                    <ChartTooltipContent active={p.active} label={p.label} className="min-w-[13rem]" payload={expand(p.payload, showUnknown, showLatency)}
                      labelFormatter={(_, pl) => fmt(hourToDate((pl?.[0]?.payload as Row)?.h ?? 0), tz)} />
                  )} />
                {area('prec')}
                {inView(last) && <ReferenceDot x={last} y={PRECISION[last]} r={4.5} fill="var(--color-prec)" stroke="var(--card)" strokeWidth={2} label={endLabel(`${PRECISION[last].toFixed(1)}%`)} />}
              </AreaChart>
            </ChartContainer>

            {/* the 25 / 10-minute gaps, shown while the walkthrough points at the onset */}
            {showGap && zoomed && !moving && (
              <>
                <Bracket x1={x(13.75)} x2={x(14.17)} top={H_PREC - 44} label="25 min" muted />
                <Bracket x1={x(14)} x2={x(14.17)} top={H_PREC - 22} label="10 min" />
              </>
            )}
          </div>

          {/* ── missing merchant category ── */}
          {showUnknown && (
            <Panel label="Missing merchant category" color="var(--chart-2)">
              <ChartContainer config={config} className="aspect-auto w-full" style={{ height: H_SMALL + (axisOn('unk') ? H_AXIS : 0) }}
                aria-label="Missing merchant categories rose from 0.4% to 31% at the same time.">
                <AreaChart {...common} margin={{ top: 6, right: MR, left: 0, bottom: 0 }}>
                  {fills}
                  <CartesianGrid vertical={false} />
                  {xAxis('unk')}
                  <YAxis width={YW} domain={[0, 40]} ticks={[0, 40]} allowDataOverflow tickLine={false} axisLine={false} tickMargin={6} tickFormatter={v => `${v}%`} />
                  {eventLines}
                  <ChartTooltip cursor={{ stroke: 'var(--foreground)', strokeOpacity: 0.2 }} content={() => null} />
                  {area('unk')}
                  {inView(last) && <ReferenceDot x={last} y={UNKNOWN_RATE[last]} r={0} label={endLabel(`${Math.round(UNKNOWN_RATE[last])}%`)} />}
                </AreaChart>
              </ChartContainer>
            </Panel>
          )}

          {/* ── server response time (only when comparing) ── */}
          {showLatency && (
            <Panel label="Server response time · flat, 40 → 41 ms" color="var(--chart-3)" spot="latency">
              <ChartContainer config={config} className="aspect-auto w-full" style={{ height: H_SMALL + (axisOn('lat') ? H_AXIS : 0) }}
                aria-label="Server response time stayed flat, 40 to 41 milliseconds.">
                <AreaChart {...common} margin={{ top: 6, right: MR, left: 0, bottom: 0 }}>
                  {fills}
                  <CartesianGrid vertical={false} />
                  {xAxis('lat')}
                  <YAxis width={YW} domain={[30, 50]} ticks={[30, 50]} allowDataOverflow tickLine={false} axisLine={false} tickMargin={6} tickFormatter={v => `${v}ms`} />
                  {eventLines}
                  <ChartTooltip cursor={{ stroke: 'var(--foreground)', strokeOpacity: 0.2 }} content={() => null} />
                  {area('lat')}
                  {inView(last) && <ReferenceDot x={last} y={LATENCY[last]} r={0} label={endLabel(`${Math.round(LATENCY[last])}ms`)} />}
                </AreaChart>
              </ChartContainer>
            </Panel>
          )}
        </div>
      </div>
    </Card>
  )
}

// The main chart's tooltip lists every visible measure for the hovered hour.
function expand(payload: TooltipContentProps<ValueType, NameType>['payload'], unk: boolean, lat: boolean) {
  const row = payload?.[0]?.payload as Row | undefined
  if (!row) return payload
  const item = (key: 'prec' | 'unk' | 'lat', value: string) => ({ ...payload![0], dataKey: key, name: key, value, color: `var(--color-${key})` })
  return [
    item('prec', `${row.prec.toFixed(1)}%`),
    ...(unk ? [item('unk', `${row.unk.toFixed(1)}%`)] : []),
    ...(lat ? [item('lat', `${row.lat} ms`)] : []),
  ] as unknown as typeof payload
}

function Panel({ label, color, spot, children }: { label: string; color: string; spot?: string; children: ReactNode }) {
  return (
    <div className="relative mt-3 animate-in fade-in duration-300" data-spot={spot}>
      <PanelLabel label={label} color={color} />
      {children}
    </div>
  )
}

function PanelLabel({ label, color }: { label: string; color: string }) {
  return (
    <div className="mb-1 flex items-center gap-2 text-[13px] font-medium text-ink2" style={{ paddingLeft: YW }}>
      <i className="size-2.5 rounded-[3px]" style={{ background: color }} />{label}
    </div>
  )
}

type LaneItem = { key: string; events: TimelineEvent[]; x: number; row: number; flip: boolean; label: string }
function layoutLane(events: TimelineEvent[], x: (h: number) => number, right: number, tz: TZ, compact: boolean): LaneItem[] {
  const sorted = [...events].sort((a, b) => a.h - b.h)
  const groups: TimelineEvent[][] = []
  for (const e of sorted) {
    const g = groups[groups.length - 1]
    if (g && x(e.h) - x(g[g.length - 1].h) < 16) g.push(e)
    else groups.push([e])
  }
  const time = (h: number) => fmt(hourToDate(h), tz)
  const hhmm = (h: number) => time(h).split(' ').pop()
  const attempt = (order: TimelineEvent[][], rowOrder: number[]) => {
  const rows: [number, number][][] = [[], []]
  const out: LaneItem[] = []
  for (const g of order) {
    const gx = x(g[g.length - 1].h), gx0 = x(g[0].h)
    const short = g.map(e => e.short).join(' · ')
    const minimal = g.length > 1 ? `${g[g.length - 1].short} +${g.length - 1}` : g[0].short
    const candidates = [...new Set(compact ? [short, minimal]
      : [g.length === 1 ? `${g[0].short} · ${time(g[0].h)}` : g.map(e => `${e.short} ${hhmm(e.h)}`).join(' · '), short, minimal])]
    const key = g.map(e => e.id).join('+')
    let placed: LaneItem | null = null
    // pass 1 keeps labels clear of other labels and of event lines; pass 2 only of other labels
    for (const strict of [true, false]) {
      for (const label of candidates) {
        const lw = label.length * 6.4 + 12
        for (const r of rowOrder) {
          if (placed) break
          for (const flip of [false, true]) {
            const a = flip ? gx0 - 10 - lw : gx + 10, b = flip ? gx0 - 10 : gx + 10 + lw
            if (a < 0 || b > right) continue
            const free = rows[r].every(([p, q]) => b < p - 8 || a > q + 8)
            const lineClear = !strict || rows.slice(r + 1).every(row => row.every(([p, q]) => gx < p - 4 || gx0 > q + 4))
            if (free && lineClear) {
              rows[r].push([a, b])
              for (let rr = r + 1; rr < rows.length; rr++) rows[rr].push([gx0 - 2, gx + 2])
              placed = { key, events: g, x: flip ? gx0 : gx, row: r, flip, label }
              break
            }
          }
        }
        if (placed) break
      }
      if (placed) break
    }
    // no room anywhere: show the marker without a label (the name is in its tooltip)
    out.push(placed ?? { key, events: g, x: gx, row: 1, flip: false, label: '' })
  }
  return out
  }
  // Try a few placement orders and keep the one that labels the most events, most fully.
  const score = (items: LaneItem[]) => items.reduce((t, i) => t + (i.label ? 100 : 0) + i.label.length, 0)
  const tries = [[[...groups].reverse(), [0, 1]], [[...groups].reverse(), [1, 0]], [groups, [0, 1]], [groups, [1, 0]]] as const
  return tries.map(([o, r]) => attempt([...o], [...r])).sort((x, y) => score(y) - score(x))[0]
}

function Bracket({ x1, x2, top, label, muted }: { x1: number; x2: number; top: number; label: string; muted?: boolean }) {
  return (
    <div className="pointer-events-none absolute flex items-center animate-in fade-in duration-300" style={{ left: x1, top }}>
      <span className={cx('relative h-2 border-x-[1.5px] border-current', muted ? 'text-muted-foreground' : 'text-foreground')} style={{ width: Math.max(2, x2 - x1) }}>
        <span className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-current" />
      </span>
      <span className="ml-1.5 rounded-full border bg-popover px-2 py-0.5 text-[12px] font-semibold leading-none text-foreground tabular-nums">{label}</span>
    </div>
  )
}
