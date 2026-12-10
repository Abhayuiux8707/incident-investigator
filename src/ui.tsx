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
// Quiet status tag: no fill, a neutral outline; the dot and label carry the status colour, so tags inform without shouting.
const dotCls: Record<Tone, string | null> = {
  neutral: null, agent: 'bg-agent-accent', human: 'bg-warn', ok: 'bg-ok', bad: 'bg-bad', warn: 'bg-warn', info: 'bg-info',
}
const textCls: Record<Tone, string> = {
  neutral: 'text-ink2', agent: 'text-ink2', human: 'text-warn', ok: 'text-ok', bad: 'text-bad', warn: 'text-warn', info: 'text-info',
}
export function Pill({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const dot = dotCls[tone]
  return (
    <Badge variant="outline" className={cn('h-6 gap-1.5 rounded-sm border-border bg-background px-2 text-[12.5px] font-medium [&>svg]:size-3', textCls[tone], className)}>
      {dot && <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', dot)} />}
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

// Tera's mark: the Teradata "t." in ink. Still by default; only `live` marks (large enough to see it) animate.
// While Tera works the dot pops into a violet AI sparkle, swings round the t, and settles back as an ink dot.
const T_PATH = 'M5.2 2.5h4.1v4.6h5v3.7h-5v5.4c0 .8.4 1.2 1.2 1.2h3.6v3.6H9.3c-2.7 0-4.1-1.4-4.1-4.1z'
const T_DOT = 'M18.70 16.70C19.91 16.70 20.90 17.69 20.90 18.90C20.90 20.11 19.91 21.10 18.70 21.10C17.49 21.10 16.50 20.11 16.50 18.90C16.50 17.69 17.49 16.70 18.70 16.70Z'
const T_STAR = 'M18.70 15.50C19.18 18.42 19.18 18.42 22.10 18.90C19.18 19.38 19.18 19.38 18.70 22.30C18.22 19.38 18.22 19.38 15.30 18.90C18.22 18.42 18.22 18.42 18.70 15.50Z'
const ORBIT_X = [0, 0.0, 3.19, 5.11, 5.54, 4.41, 1.88, -1.76, -6.07, -10.53, -14.6, -17.79, -19.71, -20.14, -19.01, -16.48, -12.84, -8.53, -4.07, 0.0, 0]
const ORBIT_Y = [0, 0.0, -4.07, -8.53, -12.84, -16.48, -19.01, -20.14, -19.71, -17.79, -14.6, -10.53, -6.07, -1.76, 1.88, 4.41, 5.54, 5.11, 3.19, 0.0, 0]
const ORBIT_T = [0, 0.16, 0.198, 0.236, 0.273, 0.311, 0.349, 0.387, 0.424, 0.462, 0.5, 0.538, 0.576, 0.613, 0.651, 0.689, 0.727, 0.764, 0.802, 0.84, 1]
const ORBIT_S = [1, 1.5, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.5, 1]
const ORBIT_D = ORBIT_T.map((_, i) => (i === 0 || i === ORBIT_T.length - 1 ? T_DOT : T_STAR))
const ON = ORBIT_T.map((_, i) => (i === 0 || i === ORBIT_T.length - 1 ? 0 : 1))
const OFF = ON.map(v => 1 - v)
export function AgentMark({ size = 22, active = false, live = false, className }: { size?: number; active?: boolean; live?: boolean; className?: string }) {
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const loop = { duration: active ? 2.2 : 2.6, ease: 'easeInOut' as const, times: ORBIT_T, repeat: Infinity, repeatDelay: active ? 0.25 : 6 }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={cn('shrink-0 overflow-visible text-foreground', className)} aria-hidden fill="currentColor">
      <path d={T_PATH} />
      {still || !live ? <path d={T_DOT} /> : (
        <motion.g key={active ? 'busy' : 'idle'} style={{ transformBox: 'fill-box', transformOrigin: '50% 50%' }}
          initial={{ x: 0, y: 0, rotate: 0, scale: 1 }}
          animate={{ x: ORBIT_X, y: ORBIT_Y, rotate: ORBIT_T.map(t => t * 540), scale: ORBIT_S }} transition={loop}>
          <motion.path initial={{ d: T_DOT }} animate={{ d: ORBIT_D, opacity: OFF }} transition={loop} />
          <motion.path fill="var(--agent-accent)" initial={{ d: T_DOT, opacity: 0 }} animate={{ d: ORBIT_D, opacity: ON }} transition={loop} />
        </motion.g>
      )}
    </svg>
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

// The monitoring platform's mark: a hexagonal network, like a molecule of data, in ink. Spokes of different
// lengths and nodes of different sizes keep it from looking static.
export function PlatformMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center text-foreground', className)} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 32 32" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 16l-3 5.2h-6L10 16l3-5.2h6Z" />
        <path d="M13 10.8l6 10.4" strokeOpacity="0.4" />
        <path d="M19 10.8l3.4-5.4M22 16l5.2 1.3M13 21.2l-3 5M10 16l-4.2-1.4" />
        <circle cx="23.6" cy="4.2" r="3" fill="currentColor" stroke="none" />
        <circle cx="28.6" cy="17.7" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="9.1" cy="27.6" r="2.5" fill="currentColor" stroke="none" />
        <circle cx="3.9" cy="13.8" r="2" fill="none" />
        <circle cx="13" cy="10.8" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="19" cy="21.2" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    </span>
  )
}
