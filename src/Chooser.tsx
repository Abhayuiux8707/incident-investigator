import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Activity, ArrowRight, Boxes, Code2, Database, ScrollText, Server } from 'lucide-react'
import { AgentMark, PlatformMark } from './ui'

// The first screen. It shows the system before the screens: five Teradata sources flow into Tera,
// and Tera reaches Maya in one of two places. The reviewer picks which one to walk through.
// Layout rule: Tera's centre, the middle source and the gap between the two cards share one horizontal line.
export type Pick = 'console' | 'vscode'

const SOURCES: { id: string; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: 'monitoring', label: 'Monitoring', icon: Activity },
  { id: 'registry', label: 'Model registry', icon: Boxes },
  { id: 'features', label: 'Feature store', icon: Database },
  { id: 'pipelines', label: 'Pipeline logs', icon: ScrollText },
  { id: 'infra', label: 'Server change log', icon: Server },
]
// Each approach keeps one colour everywhere it appears: its line, its node, its label and button.
// `ink` is the darker step, used for text and the button so both pass contrast on white.
const ACCENT: Record<Pick, { line: string; ink: string }> = {
  console: { line: '#3458F4', ink: '#3458F4' },
  vscode: { line: '#EA7A2F', ink: '#C2410C' },
}
const STATUS = ['Reading 5 sources inside Teradata', 'Ranking the possible causes', 'Testing fixes on 56 hours of traffic', 'Waiting for Maya’s approval']
const BG = '#F7F8FB'

export function Chooser({ onPick }: { onPick: (a: Pick) => void }) {
  useEffect(() => {
    document.title = 'Tera · two approaches'
    document.documentElement.classList.remove('dark')
  }, [])
  const box = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<{ id: string; d: string; to?: Pick }[]>([])
  const [hover, setHover] = useState<Pick | null>(null)
  const [status, setStatus] = useState(0)
  useEffect(() => { const t = setInterval(() => setStatus(i => (i + 1) % STATUS.length), 2600); return () => clearInterval(t) }, [])

  // Lines are drawn between the real dots on screen, so they stay attached at any width.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const calc = () => {
      const b = el.getBoundingClientRect()
      const at = (id: string) => {
        const n = el.querySelector<HTMLElement>(`[data-dot="${id}"]`)
        if (!n || !n.offsetParent) return null
        const r = n.getBoundingClientRect()
        return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top }
      }
      const curve = (a: { x: number; y: number }, c: { x: number; y: number }) => {
        const dx = Math.max(40, (c.x - a.x) * 0.55)
        return `M${a.x},${a.y} C${a.x + dx},${a.y} ${c.x - dx},${c.y} ${c.x},${c.y}`
      }
      const into = at('core-in'), out = at('core-out')
      const next: { id: string; d: string; to?: Pick }[] = []
      if (into) SOURCES.forEach(s => { const a = at(`src-${s.id}`); if (a) next.push({ id: s.id, d: curve(a, into) }) })
      if (out) (['console', 'vscode'] as Pick[]).forEach(p => { const c = at(`out-${p}`); if (c) next.push({ id: p, d: curve(out, c), to: p }) })
      setLines(next)
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(el)
    document.fonts?.ready.then(calc)
    // and once more after the nodes finish sliding in
    const t = [window.setTimeout(calc, 700), window.setTimeout(calc, 1200)]
    return () => { ro.disconnect(); t.forEach(clearTimeout) }
  }, [])

  return (
    <main className="relative min-h-svh overflow-hidden text-slate-900" style={{ background: BG, fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* Backdrop: a faint dot grid and two soft washes, one per approach. */}
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{
        backgroundImage: 'radial-gradient(rgba(15,23,42,0.10) 1px, transparent 1px)', backgroundSize: '22px 22px',
        maskImage: 'radial-gradient(ellipse 70% 60% at 50% 55%, black 25%, transparent 80%)', WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 55%, black 25%, transparent 80%)',
      }} />
      <div aria-hidden className="pointer-events-none absolute top-[35%] left-[10%] size-[460px] rounded-full opacity-[0.10] blur-[120px]" style={{ background: ACCENT.console.line }} />
      <div aria-hidden className="pointer-events-none absolute top-[45%] right-[6%] size-[420px] rounded-full opacity-[0.10] blur-[120px]" style={{ background: ACCENT.vscode.line }} />

      <div className="relative mx-auto flex min-h-svh max-w-[1320px] flex-col px-6 py-8 lg:px-10 lg:py-10">
        <motion.header initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[13px] text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            Agentic AI Design Challenge · Teradata
          </span>
          <h1 className="mt-4 text-[32px] leading-[1.15] font-semibold tracking-tight text-slate-900 md:text-[42px]">Two approaches to Tera, the incident agent</h1>
          <p className="mx-auto mt-3 max-w-[720px] text-pretty text-[16px] leading-relaxed text-slate-600">
            Maya’s fraud model dropped from 91% to 83% precision over a weekend, and finding out why means checking four tools by hand. See how Tera helps her find the cause and fix it.
          </p>
        </motion.header>

        <div ref={box} className="relative mt-10 flex flex-1 items-center lg:mt-14">
          <svg className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block" aria-hidden>
            {lines.map((l, i) => {
              const color = l.to ? ACCENT[l.to].line : '#94A3B8'
              const lit = l.to ? hover === null || hover === l.to : true
              return (
                <g key={l.id}>
                  <path d={l.d} fill="none" stroke={color} strokeWidth={l.to && hover === l.to ? 2.25 : 1.5}
                    strokeOpacity={l.to ? (lit ? (hover ? 1 : 0.6) : 0.18) : 0.55} className="transition-[stroke-opacity,stroke-width] duration-300" />
                  {/* A small pulse travels along each line: data in from the sources, findings out to Maya. */}
                  <path d={l.d} fill="none" stroke={l.to ? color : ACCENT.console.line} strokeWidth={2.5} strokeLinecap="round" pathLength={100} strokeDasharray="4 96"
                    className="flow-pulse" opacity={lit ? 0.9 : 0.15}
                    style={{ animation: `flow ${l.to ? (hover === l.to ? 1.3 : 2.4) : 2.2 + i * 0.37}s linear ${i * 0.45}s infinite` } as CSSProperties} />
                </g>
              )
            })}
          </svg>

          <div className="grid w-full items-center gap-10 lg:grid-cols-[minmax(220px,0.85fr)_auto_minmax(440px,1.5fr)] lg:gap-16">
            {/* Sources: one straight column; its middle row sits on the centre line. */}
            <div className="relative hidden flex-col items-end gap-7 lg:flex">
              {SOURCES.map((s, i) => (
                <motion.div key={s.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, delay: 0.1 + i * 0.06 }}
                  className="flex items-center gap-4">
                  <span className="text-[14px] text-slate-700">{s.label}</span>
                  <span className="relative grid size-12 place-items-center rounded-full border border-slate-200 bg-white shadow-[0_4px_14px_-6px_rgba(52,88,244,0.35)]">
                    <s.icon className="size-5 text-[#3458F4]" strokeWidth={1.7} />
                    <span data-dot={`src-${s.id}`} className="absolute top-1/2 -right-1 size-2 -translate-y-1/2 rounded-full bg-slate-400" style={{ boxShadow: `0 0 0 3px ${BG}` }} />
                  </span>
                </motion.div>
              ))}
            </div>

            <Core status={STATUS[status]} />

            {/* Two equal-height cards, so the gap between them lands on the centre line. */}
            <div className="grid auto-rows-fr gap-5">
              <Approach id="console" n={1} delay={0.2} hover={hover} onHover={setHover} onPick={onPick} icon={ConsoleLogo}
                title="Monitoring console" lede="The alert opens a console built around the incident."
                fits="Teams who triage and review together" costs="One more tool to open" />
              <Approach id="vscode" n={2} delay={0.28} hover={hover} onHover={setHover} onPick={onPick} icon={Code2}
                title="VS Code extension" lede="The alert opens Maya’s editor, next to the code that caused it."
                fits="Data scientists who work in code" costs="Less room to compare options" />
            </div>
          </div>
        </div>

        <footer className="mt-10 text-center text-[13px] text-slate-500 lg:mt-12">
          Designed by <span className="font-medium text-slate-700">Abhay Singh</span> · December 2026
        </footer>
      </div>
    </main>
  )
}

// Tera at the centre: the agent's gradient ring, its mark, and one line on what it's doing.
// Only the orb takes up layout room; the caption hangs below it, so the orb's centre is the row's centre.
function Core({ status }: { status: string }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, delay: 0.1 }}
      className="relative mx-auto mb-16 lg:mb-0">
      <div className="relative grid size-[200px] place-items-center">
        <div className="absolute inset-0 rounded-full border border-slate-200/80" />
        <div className="absolute inset-3 rounded-full motion-safe:animate-[agent-spin_16s_linear_infinite]"
          style={{ background: 'conic-gradient(from 0deg, #ec4899, #a855f7, #6366f1, #3b82f6, rgba(59,130,246,0) 72%, #ec4899)', WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))', mask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))' }} />
        <div className="absolute inset-7 rounded-full border border-white shadow-[0_24px_60px_-22px_rgba(52,88,244,0.55)]" style={{ background: 'radial-gradient(circle at 50% 35%, #EEF0FF, #FFFFFF 72%)' }} />
        <AgentMark size={60} live className="relative text-slate-900" />
        <span data-dot="core-in" className="absolute top-1/2 left-0 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-500 max-lg:hidden" style={{ boxShadow: `0 0 0 3px ${BG}` }} />
        <span data-dot="core-out" className="absolute top-1/2 right-0 size-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-500 max-lg:hidden" style={{ boxShadow: `0 0 0 3px ${BG}` }} />
      </div>
      <div className="absolute top-full left-1/2 mt-4 w-72 -translate-x-1/2 text-center">
        <div className="text-[15px] font-semibold text-slate-900">Tera</div>
        <div className="mt-1 h-5 text-[13px] text-[#3458F4]" aria-live="off">
          <AnimatePresence mode="wait">
            <motion.span key={status} className="block" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.25 }}>{status}…</motion.span>
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  )
}

function Approach({ id, n, delay, hover, onHover, onPick, icon: Icon, title, lede, fits, costs }: {
  id: Pick; n: number; delay: number; hover: Pick | null; onHover: (p: Pick | null) => void; onPick: (p: Pick) => void
  icon: ComponentType<{ className?: string; style?: CSSProperties }>; title: string; lede: string; fits: string; costs: string
}) {
  const a = ACCENT[id]
  const on = hover === id
  return (
    <motion.button initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, delay }}
      onClick={() => onPick(id)} onMouseEnter={() => onHover(id)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(id)} onBlur={() => onHover(null)}
      className="group relative flex h-full items-start gap-5 rounded-2xl border bg-white p-5 text-left transition-[border-color,box-shadow] duration-300 focus-visible:outline-none"
      style={{ borderColor: on ? `${a.line}99` : '#E2E8F0', boxShadow: on ? `0 16px 44px -20px ${a.line}` : '0 1px 2px rgba(15,23,42,0.05)' }}>
      {/* The line from Tera lands on the card's left edge, at its vertical centre. */}
      <span data-dot={`out-${id}`} className="absolute top-1/2 left-0 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full max-lg:hidden" style={{ background: a.line, boxShadow: `0 0 0 3px ${BG}` }} />
      <span className="relative grid size-14 shrink-0 place-items-center rounded-full border bg-white" style={{ borderColor: `${a.line}40`, boxShadow: `0 8px 22px -10px ${a.line}` }}>
        <Icon className="size-6" style={{ color: a.line }} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11.5px] font-semibold tracking-[0.16em] uppercase" style={{ color: a.ink }}>Approach {n}</span>
        <span className="mt-1 flex items-center justify-between gap-3">
          <span className="text-[21px] font-semibold tracking-tight text-slate-900">{title}</span>
          <span className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13.5px] font-semibold text-white transition-[gap] duration-200 group-hover:gap-2.5" style={{ background: a.ink }}>
            Open <ArrowRight className="size-4" />
          </span>
        </span>
        <span className="mt-1 block text-[14.5px] leading-relaxed text-slate-600">{lede}</span>
        <span className="mt-3 grid gap-1 border-t border-slate-100 pt-3 text-[13px] leading-snug">
          <span><span className="text-slate-400">Best for </span><span className="text-slate-700">{fits}</span></span>
          <span><span className="text-slate-400">Trade-off </span><span className="text-slate-700">{costs}</span></span>
        </span>
      </span>
    </motion.button>
  )
}

// The console's own logo (the one in its sidebar and alert email), in the console's accent.
function ConsoleLogo({ className, style }: { className?: string; style?: CSSProperties }) {
  return <span className={`${className ?? ''} grid !size-[30px] place-items-center`} style={style}><PlatformMark size={30} className="text-current" /></span>
}
