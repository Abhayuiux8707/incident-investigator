import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Activity, Boxes, Database, Server, Workflow, User, MessageSquare, SplitSquareHorizontal } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button as UIButton } from '@/components/ui/button'
import { Card as UICard, CardAction as UICardAction, CardDescription as UICardDescription, CardHeader as UICardHeader, CardTitle as UICardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { AnimatePresence, motion } from 'framer-motion'
import type { CauseStatus, SourceId } from './data'

// Thin wrappers over shadcn/ui so every screen shares one vocabulary.
export const cx = cn

export type Tone = 'neutral' | 'agent' | 'human' | 'ok' | 'bad' | 'warn' | 'info'
// Soft status tag, as in Teradata's product UI: tinted fill, coloured text, small corner radius.
const tagCls: Record<Tone, string> = {
  neutral: 'bg-muted text-ink2', agent: 'bg-agent-soft text-agent', human: 'bg-warn-soft text-warn', ok: 'bg-ok-soft text-ok',
  bad: 'bg-bad-soft text-bad', warn: 'bg-warn-soft text-warn', info: 'bg-info-soft text-info',
}
export function Pill({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <Badge variant="outline" className={cn('h-6 gap-1 rounded-sm border-transparent px-2 text-[12.5px] font-medium [&>svg]:size-3', tagCls[tone], className)}>
      {children}
    </Badge>
  )
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'human' | 'danger' | 'link'
const variantMap = { primary: 'default', human: 'default', secondary: 'outline', ghost: 'ghost', danger: 'destructive', link: 'link' } as const
export function Button({ variant = 'secondary', size = 'md', className, ...rest }: Omit<ComponentProps<'button'>, 'size'> & { variant?: BtnVariant; size?: 'xs' | 'sm' | 'md' }) {
  return <UIButton {...rest} variant={variantMap[variant]} size={size === 'md' ? 'default' : size} className={cn('cursor-pointer', className)} />
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <UICard className={cn('min-w-0 gap-0 rounded-lg py-0 shadow-xs', className)}>{children}</UICard>
}
// shadcn CardHeader / CardTitle / CardDescription / CardAction. On narrow cards the action
// (legend, status badge) drops under the title instead of squeezing it.
export function CardHeader({ title, subtitle, right, icon }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode; icon?: ReactNode }) {
  return (
    <UICardHeader className="gap-1 px-5 pt-5 pb-4 has-data-[slot=card-action]:grid-cols-1 @xl/card-header:has-data-[slot=card-action]:grid-cols-[1fr_auto]">
      <UICardTitle className="col-start-1 flex items-center gap-2 text-[15px] leading-snug font-semibold">
        {icon && <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>}{title}
      </UICardTitle>
      {subtitle && <UICardDescription className="col-start-1 text-[14px] leading-relaxed">{subtitle}</UICardDescription>}
      {right && (
        <UICardAction className="col-start-1 row-span-1 row-start-3 mt-1.5 justify-self-start @xl/card-header:col-start-2 @xl/card-header:row-span-2 @xl/card-header:row-start-1 @xl/card-header:mt-0 @xl/card-header:justify-self-end">
          {right}
        </UICardAction>
      )}
    </UICardHeader>
  )
}

export function SourceIcon({ id, size = 14 }: { id: SourceId | 'user' | 'ravi' | 'segment'; size?: number }) {
  const I = { monitoring: Activity, featureStore: Database, pipelineLogs: Workflow, registry: Boxes, infraLog: Server, user: User, ravi: MessageSquare, segment: SplitSquareHorizontal }[id]
  return <I size={size} strokeWidth={1.8} />
}
export const SOURCE_LABEL: Record<string, string> = {
  monitoring: 'Monitoring', featureStore: 'Feature store', pipelineLogs: 'Pipeline logs', registry: 'Model registry', infraLog: 'Server change log', user: 'You', ravi: 'Ravi (MLOps)', segment: 'Merchant check',
}

// Plain-language verdicts. Each says what the evidence means, not how it was scored.
export const STATUS_META: Record<CauseStatus, { label: string; tone: Tone }> = {
  checking: { label: 'Checking', tone: 'agent' },
  supported: { label: 'Strong evidence', tone: 'ok' },
  partial: { label: 'Some evidence', tone: 'info' },
  unlikely: { label: 'Unlikely', tone: 'neutral' },
  'ruled-out': { label: 'Ruled out', tone: 'neutral' },
  unverified: { label: 'Not confirmed', tone: 'warn' },
  'not-checked': { label: 'Couldn’t check', tone: 'warn' },
}

export function useMedia(query: string) {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setM(mq.matches)
    on(); mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return m
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  // Measure before first paint so charts never render at a guessed width.
  useLayoutEffect(() => {
    if (!ref.current) return
    const cs = getComputedStyle(ref.current)
    setW(ref.current.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

// The assistant's mark: a simple lens (it looks into things) on the gradient orb. A rotating halo shows it is working.
export function AgentMark({ size = 22, active = false, className }: { size?: number; active?: boolean; className?: string }) {
  return (
    <span className={cn('relative inline-grid shrink-0 place-items-center', className)} style={{ width: size, height: size }}>
      {active && <span className="agent-halo" aria-hidden />}
      <span className="agent-gradient relative grid h-full w-full place-items-center rounded-full ring-2 ring-card" data-busy={active}>
        <svg width={size * 0.52} height={size * 0.52} viewBox="0 0 24 24" fill="none" aria-hidden>
          <circle cx="12" cy="12" r="6.5" stroke="white" strokeWidth="2.4" />
          <circle className="agent-pupil" cx="12" cy="12" r="2.4" fill="white" />
        </svg>
      </span>
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-sm border bg-muted px-1 font-mono text-[10px] text-muted-foreground">{children}</kbd>
}

// One smooth reveal for all progressive disclosure: height eases open, content fades in after.
export const EXPAND = {
  initial: { height: 0, opacity: 0 },
  animate: { height: 'auto', opacity: 1, transition: { height: { duration: 0.34, ease: [0.32, 0.72, 0, 1] }, opacity: { duration: 0.22, delay: 0.08 } } },
  exit: { height: 0, opacity: 0, transition: { height: { duration: 0.26, ease: [0.32, 0.72, 0, 1] }, opacity: { duration: 0.12 } } },
} as const
export function Expand({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  return (
    <AnimatePresence initial={false}>
      {open && <motion.div {...EXPAND} className={cn('overflow-hidden', className)}>{children}</motion.div>}
    </AnimatePresence>
  )
}
