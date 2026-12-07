import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Boxes, FlaskConical, Gauge, LayoutGrid, Moon, RotateCcw, ScrollText, Send, Settings, ShieldCheck, Sun } from 'lucide-react'
import { useScenario, type Scenario } from './engine'
import { BASE_RECALL, OTHER_INCIDENTS, SOURCES, SOURCE_ORDER, VARIANTS, fmt, hourToDate, type TZ } from './data'
import { Timeline } from './components/Timeline'
import { Causes, Coverage } from './components/Causes'
import { AgentPanel } from './components/AgentPanel'
import { AgentLauncher } from './components/AgentLauncher'
import { ApprovalSheet, DecisionRoom } from './components/Decision'
import { AuditTable, Execution, Resolution } from './components/Outcome'
import { Spotlight } from './components/Spotlight'
import { DriftChart, RecommendCard, Section } from './components/Reasoning'
import { PrecisionSparkline } from './components/charts'
import { Button, Pill, SourceIcon, cx, useMedia } from './ui'
import { useTheme } from './theme'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger } from '@/components/ui/sidebar'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'

const PANEL_W = 400

export default function App() {
  const s = useScenario()
  const [tz, setTz] = useState<TZ>('IST')
  const [auditOpen, setAuditOpen] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [theme, setTheme] = useTheme()
  // Wide screens: the assistant docks beside the work. Narrower: it slides over the page.
  const canDock = useMedia('(min-width: 1200px)')
  const roomy = useMedia('(min-width: 1600px)')
  const [navOpen, setNavOpen] = useState(true)
  // While the assistant is open on mid-size screens, the sidebar folds to icons to give the work room.
  useEffect(() => { if (!roomy) setNavOpen(!s.panelOpen) }, [s.panelOpen, roomy])
  const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light')

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider open={navOpen} onOpenChange={setNavOpen} className="h-svh overflow-hidden" style={{ '--sidebar-width': '16rem' } as React.CSSProperties}>
        <AppSidebar s={s} theme={theme} onTheme={toggleTheme} onPreview={setPreview} />
        <SidebarInset className="@container min-w-0 overflow-hidden">
          <SiteHeader s={s} tz={tz} setTz={setTz} onAudit={() => setAuditOpen(true)} />
          <div className="min-h-0 flex-1 overflow-y-auto">
            <PageHeader s={s} />
            <div className="mx-auto max-w-[1240px] space-y-5 px-4 pt-6 pb-28 @3xl:px-6">
              <AnimatePresence mode="wait">
                <motion.div key={s.view + (s.stage === 'reopened' ? 'r' : '')} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="space-y-5">
                  {s.view === 'investigation' && <InvestigationView s={s} tz={tz} />}
                  {s.view === 'decision' && (
                    <>
                      {s.stage === 'executing' || s.stage === 'monitoring' || s.stage === 'reopened' ? <Execution s={s} /> : <DecisionRoom s={s} />}
                    </>
                  )}
                  {s.view === 'resolution' && <Resolution s={s} tz={tz} />}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
          <PrototypeControls s={s} />
        </SidebarInset>

        {canDock ? (
          <motion.div initial={false} animate={{ width: s.panelOpen ? PANEL_W : 0 }} transition={{ type: 'spring', stiffness: 320, damping: 36 }}
            className="h-svh shrink-0 overflow-hidden" aria-hidden={!s.panelOpen}>
            <div className="h-full" style={{ width: PANEL_W }}>
              <AgentPanel s={s} tz={tz} />
            </div>
          </motion.div>
        ) : (
          <AnimatePresence>
            {s.panelOpen && (
              <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 36 }}
                className="fixed inset-y-0 right-0 z-40 w-full shadow-float sm:w-[400px]">
                <AgentPanel s={s} tz={tz} />
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </SidebarProvider>

      <AgentLauncher s={s} />
      <Spotlight s={s} />
      <ApprovalSheet s={s} />
      <RaviDraft s={s} />
      <AuditDrawer open={auditOpen} onClose={() => setAuditOpen(false)} s={s} tz={tz} />
      <IncidentPreview id={preview} onClose={() => setPreview(null)} />
    </TooltipProvider>
  )
}

// ------------------------------------------------------------------ chrome (shadcn Sidebar, dashboard-01 pattern)
const NAV = [
  { I: LayoutGrid, l: 'Overview' },
  { I: Boxes, l: 'Models' },
  { I: Gauge, l: 'Monitoring' },
  { I: Bell, l: 'Incidents', active: true },
  { I: FlaskConical, l: 'Experiments' },
]
const activeCls = 'data-[active=true]:bg-primary/10 data-[active=true]:text-primary data-[active=true]:font-medium'

function AppSidebar({ s, theme, onTheme, onPreview }: { s: Scenario; theme: string; onTheme: () => void; onPreview: (id: string) => void }) {
  const live = s.stage !== 'resolved'
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Model monitoring">
              <div className="grid size-8 shrink-0 place-items-center rounded-md bg-foreground text-sm font-bold text-background">M</div>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold">Model monitoring</span>
                <span className="truncate text-xs text-muted-foreground">Card fraud · Production</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="[scrollbar-width:thin]">
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarMenu>
            {NAV.map(({ I, l, active }) => (
              <SidebarMenuItem key={l}>
                <SidebarMenuButton tooltip={l} isActive={active} className={activeCls}><I /><span>{l}</span></SidebarMenuButton>
                {l === 'Incidents' && live && <SidebarMenuBadge className="rounded-sm bg-bad-soft text-bad peer-data-[active=true]/menu-button:text-bad">1</SidebarMenuBadge>}
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup className="group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel>Recent incidents</SidebarGroupLabel>
          <SidebarMenu>
            {OTHER_INCIDENTS.map(i => (
              <SidebarMenuItem key={i.id}>
                <SidebarMenuButton size="lg" onClick={() => onPreview(i.id)} className="h-auto items-start py-2">
                  <div className="grid min-w-0 flex-1 gap-0.5 text-left leading-snug">
                    <span className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground"><span className="truncate">{i.model}</span><span className="shrink-0">{i.when}</span></span>
                    <span className="truncate text-[13px]">{i.title}</span>
                    <span className="text-[11px] text-muted-foreground">{i.type} · {i.state}</span>
                  </div>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip={theme === 'light' ? 'Dark theme' : 'Light theme'} onClick={onTheme} aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}>
              {theme === 'light' ? <Moon /> : <Sun />}<span>{theme === 'light' ? 'Dark theme' : 'Light theme'}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Settings"><Settings /><span>Settings</span></SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Maya · Data scientist">
              <Avatar className="size-8 rounded-md"><AvatarFallback className="rounded-md bg-warn-soft text-xs font-semibold text-warn">M</AvatarFallback></Avatar>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-medium">Maya</span>
                <span className="truncate text-xs text-muted-foreground">Data scientist · Fraud</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

export function stageLabel(s: Scenario) {
  if (s.busy) return 'Assistant is investigating…'
  return ({
    investigating: 'Assistant is investigating…', findings: s.flags.round === 2 ? 'Found what it missed' : 'Likely cause found', decision: 'Waiting for your decision',
    executing: 'Applying your approved fix', monitoring: 'Watching recovery', reopened: 'Fix didn’t work · reopened', resolved: 'Resolved',
  } as const)[s.stage]
}

function SiteHeader({ s, tz, setTz, onAudit }: { s: Scenario; tz: TZ; setTz: (t: TZ) => void; onAudit: () => void }) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4 @3xl:px-6">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap whitespace-nowrap">
          <BreadcrumbItem className="hidden @2xl:inline-flex"><BreadcrumbLink asChild><button>Models</button></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator className="hidden @2xl:block" />
          <BreadcrumbItem className="hidden @lg:inline-flex"><BreadcrumbLink asChild><button className="font-mono text-[13px]">fraud-score-v4.2</button></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator className="hidden @lg:block" />
          <BreadcrumbItem><BreadcrumbPage className="font-mono text-[13px]">INC-2041</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="ml-auto flex items-center gap-2">
        <ToggleGroup type="single" value={tz} onValueChange={v => v && setTz(v as TZ)} variant="outline" size="sm" aria-label="Time zone" className="hidden @md:flex">
          {(['IST', 'UTC'] as TZ[]).map(t => <ToggleGroupItem key={t} value={t} className="h-8 px-2.5 text-xs">{t}</ToggleGroupItem>)}
        </ToggleGroup>
        <AccessMenu />
        <Button size="sm" variant="secondary" onClick={onAudit} className="h-8 text-xs" aria-label="Audit log"><ScrollText /><span className="hidden @2xl:inline">Audit log</span><Badge variant="secondary" className="h-5 rounded-sm px-1.5 font-mono text-[10.5px]">{s.audit.length}</Badge></Button>
      </div>
    </header>
  )
}

function PageHeader({ s }: { s: Scenario }) {
  const steps = ['Detect', 'Investigate', 'Decide', 'Approve', 'Monitor', 'Resolve']
  const idx = { investigating: 1, findings: 1, reopened: 1, decision: 2, executing: 3, monitoring: 4, resolved: 5 }[s.stage] + (s.stage === 'resolved' ? 1 : 0)
  const tabs: { id: Scenario['view']; label: string; enabled: boolean }[] = [
    { id: 'investigation', label: 'Investigation', enabled: true },
    { id: 'decision', label: 'Fix options', enabled: s.approved.length > 0 || ['decision', 'executing', 'monitoring', 'reopened'].includes(s.stage) },
    { id: 'resolution', label: 'Outcome', enabled: s.stage === 'resolved' },
  ]
  return (
    <div className="border-b bg-background">
      <div className="mx-auto max-w-[1240px] px-4 pt-6 @3xl:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold tracking-tight @3xl:text-2xl">Fraud model precision dropped</h1>
            <p className="mt-1 text-sm text-muted-foreground">fraud-score-v4.2 · real-time card scoring · Owner: <span className="text-foreground">Maya (you)</span></p>
          </div>
          <Progress steps={steps} idx={idx} bad={s.stage === 'reopened'} />
        </div>
        <Tabs value={s.view} onValueChange={v => s.setView(v as Scenario['view'])} className="mt-4">
          <TabsList variant="line" aria-label="Views" className="h-auto gap-5 p-0">
            {tabs.map(t => (
              <TabsTrigger key={t.id} value={t.id} disabled={!t.enabled}
                className="flex-none rounded-none px-0 pt-1 pb-3 text-sm group-data-[orientation=horizontal]/tabs:after:bottom-[-1px] data-[state=active]:after:bg-primary">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ progress: where the incident is
// One thin segment per stage, labelled underneath. Done segments are filled, the current one
// carries a slow sweep so it reads as "in progress", and upcoming ones are empty tracks.
function Progress({ steps, idx, bad }: { steps: string[]; idx: number; bad: boolean }) {
  const done = idx >= steps.length
  const seg = (i: number) => cx('relative h-1 overflow-hidden rounded-full',
    i < idx ? 'bg-primary' : i === idx ? (bad ? 'bg-bad/25' : 'bg-primary/20') : 'bg-muted-foreground/20')
  return (
    <>
      <ol aria-label="Progress" className="hidden grid-cols-6 gap-1.5 @4xl:grid">
        {steps.map((st, i) => (
          <li key={st} aria-current={i === idx ? 'step' : undefined} className="w-[84px]">
            <div className={seg(i)}>{i === idx && <span className={cx('seg-live absolute inset-0', bad && 'seg-live-bad')} />}</div>
            <div className={cx('mt-2 text-[12px]', i === idx ? (bad ? 'font-medium text-bad' : 'font-medium text-foreground') : 'text-muted-foreground')}>
              {st}<span className="sr-only">{i < idx ? ', done' : i === idx ? ', in progress' : ''}</span>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex w-full items-center gap-3 @4xl:hidden" aria-hidden>
        <div className="grid flex-1 grid-cols-6 gap-1">{steps.map((st, i) => <div key={st} className={seg(i)}>{i === idx && <span className={cx('seg-live absolute inset-0', bad && 'seg-live-bad')} />}</div>)}</div>
        <span className={cx('shrink-0 text-[12px]', bad ? 'text-bad' : 'text-muted-foreground')}>{done ? 'Resolved' : `${steps[idx]} · ${idx + 1} of ${steps.length}`}</span>
      </div>
    </>
  )
}

// ------------------------------------------------------------------ situation: how serious, in one glance
// The one place the headline numbers live. Everything below explains them.
function Situation({ s, tz }: { s: Scenario; tz: TZ }) {
  const kpis: { k: string; v: string; sub: string; tone?: 'bad'; spark?: boolean }[] = [
    { k: 'Precision', v: '83.0%', sub: 'Normally 91.1%', tone: 'bad', spark: true },
    { k: 'Good transactions flagged', v: '~1,900 a day', sub: 'Fraud Ops reviews up 89%' },
    { k: 'Fraud caught', v: `${BASE_RECALL}%`, sub: 'Unchanged' },
    { k: 'Started', v: s.revealed ? fmt(hourToDate(14.17), tz) : 'Finding…', sub: '55 hours ago, still ongoing' },
  ]
  return (
    <div className="rounded-lg border bg-card shadow-xs">
      <div className="px-5 pt-4">
        <div className="flex items-center gap-2 text-[12px] font-medium text-bad"><span className="size-1.5 rounded-full bg-bad pulse-dot" />High impact</div>
        <p className="mt-1 text-[15px] font-medium leading-snug text-foreground">The model is flagging too many good transactions as fraud. Real fraud is still caught at the normal rate.</p>
      </div>
      <dl className="grid grid-cols-1 gap-x-8 gap-y-4 px-5 pt-4 pb-5 @lg:grid-cols-2 @4xl:grid-cols-4">
        {kpis.map(i => (
          <div key={i.k} className="flex min-w-0 items-end justify-between gap-3">
            <div className="min-w-0">
              <dt className="text-[12px] text-muted-foreground">{i.k}</dt>
              <dd className={cx('mt-0.5 text-[22px] font-semibold leading-tight tracking-tight tabular-nums', i.tone === 'bad' ? 'text-bad' : 'text-foreground')}>{i.v}</dd>
              <dd className="mt-0.5 text-[12px] text-muted-foreground">{i.sub}</dd>
            </div>
            {i.spark && <PrecisionSparkline />}
          </div>
        ))}
      </dl>
    </div>
  )
}

function InvestigationView({ s, tz }: { s: Scenario; tz: TZ }) {
  const blocked = (s.variant === 'low' || s.variant === 'conflict') && !s.flags.unblocked
  return (
    <div className="space-y-10">
      <Situation s={s} tz={tz} />
      <Section n="1" title="Recognize" sub="What happened, when, and how big it is" state={s.revealed ? 'done' : 'working'}>
        <Timeline s={s} tz={tz} />
        <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <DriftChart s={s} />
          <Coverage s={s} />
        </div>
      </Section>
      <Section n="2" title="Reason" sub="Why it happened, and how sure the assistant is" state={!s.revealed ? 'working' : blocked ? 'blocked' : s.busy ? 'working' : 'done'}>
        <Causes s={s} />
      </Section>
      <Section n="3" title="Recommend" sub="What to do next. Nothing changes without your approval" state={!s.revealed ? 'waiting' : blocked ? 'blocked' : 'done'}>
        <RecommendCard s={s} />
      </Section>
    </div>
  )
}

// ------------------------------------------------------------------ dialogs
function RaviDraft({ s }: { s: Scenario }) {
  return (
    <Dialog open={s.flags.ravi === 'drafting'} onOpenChange={o => !o && s.act('ravi-cancel')}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Ask MLOps to confirm</DialogTitle>
          <DialogDescription>Drafted by the assistant. Nothing is sent until you press Send.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-[13px]">
          <div className="flex gap-2 text-muted-foreground"><span className="w-10">To</span><span className="text-foreground">Ravi Menon · #mlops-oncall</span></div>
          <div className="rounded-md border bg-muted px-3.5 py-3 leading-relaxed text-ink2">
            Hi Ravi, I’m looking into a precision drop on <b className="text-foreground">fraud-score-v4.2</b> that started Sat 02:10. Did the 01:45 server upgrade change anything in the scoring service’s settings, environment or libraries, apart from the numpy patch?
            <div className="mt-2 text-[12px] text-primary">↳ Read-only link to INC-2041</div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => s.act('ravi-cancel')}>Cancel</Button>
          <Button variant="primary" onClick={() => s.act('ravi-send')}><Send />Send</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AuditDrawer({ open, onClose, s, tz }: { open: boolean; onClose: () => void; s: Scenario; tz: TZ }) {
  return (
    <Sheet open={open} onOpenChange={o => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-[640px]">
        <SheetHeader className="border-b">
          <SheetTitle>Audit log · INC-2041</SheetTitle>
          <SheetDescription>Every read, decision and change, in order. Entries can’t be edited.</SheetDescription>
        </SheetHeader>
        <div className="overflow-y-auto p-4"><AuditTable s={s} tz={tz} compact /></div>
      </SheetContent>
    </Sheet>
  )
}

function IncidentPreview({ id, onClose }: { id: string | null; onClose: () => void }) {
  const i = OTHER_INCIDENTS.find(x => x.id === id)
  return (
    <Dialog open={!!i} onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-[460px]">
        {i && (
          <>
            <DialogHeader>
              <span className="text-[11.5px] text-muted-foreground">{i.model} · {i.when}</span>
              <DialogTitle>{i.title}</DialogTitle>
              <div className="flex gap-1.5"><Pill>{i.type}</Pill><Pill tone="ok">{i.state}</Pill></div>
            </DialogHeader>
            <p className="text-[13px] leading-relaxed text-ink2">{i.behaviour}</p>
            <p className="text-[11.5px] text-muted-foreground">Summary only in this prototype. It shows the same investigation pattern on other kinds of failure.</p>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function AccessMenu() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="secondary" className="h-8 text-xs" aria-label="Read-only access"><ShieldCheck className="text-ok" /><span className="hidden @2xl:inline">Read-only access</span></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(420px,calc(100vw-24px))] p-4">
        <div className="text-[13.5px] font-semibold">What the assistant can access</div>
        <p className="mt-0.5 text-[12px] text-muted-foreground">It reads to investigate. It can’t change anything on its own.</p>
        <table className="mt-3 w-full text-[12.5px]">
          <thead><tr className="text-left text-[11px] text-muted-foreground"><th className="pb-1.5 font-medium">Source</th><th className="pb-1.5 font-medium">Can read</th><th className="pb-1.5 font-medium">Can change</th></tr></thead>
          <tbody>
            {SOURCE_ORDER.map(id => (
              <tr key={id} className="border-t">
                <td className="py-1.5 text-foreground"><span className="inline-flex items-center gap-1.5"><SourceIcon id={id} size={12} />{SOURCES[id].name}</span></td>
                <td className="py-1.5 text-ok">{id === 'infraLog' ? 'Change events only' : 'Yes'}</td>
                <td className="py-1.5 text-muted-foreground">{id === 'pipelineLogs' || id === 'registry' ? 'Only with your approval' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-3 space-y-1.5 text-[12px] leading-relaxed text-ink2">
          <li>• Works with summaries and statistics. Individual transactions stay in their source systems.</li>
          <li>• Customer details are masked before analysis (for example, card ••••4821).</li>
          <li>• Production changes are made by a separate service, only after the model owner approves.</li>
          <li>• Every read, decision and change is kept in the audit log for 7 years.</li>
        </ul>
      </PopoverContent>
    </Popover>
  )
}

function PrototypeControls({ s }: { s: Scenario }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="absolute bottom-4 left-4 z-30 flex items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-[12px] text-ink2 shadow-float hover:text-foreground">
          <FlaskConical size={13} className="text-warn" />Prototype · {VARIANTS.find(v => v.id === s.variant)?.label}
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-[320px] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[12px] font-semibold">Scenario</span>
          <Pill tone="warn">Simulated data</Pill>
        </div>
        <div className="space-y-1" role="radiogroup" aria-label="Scenario">
          {VARIANTS.map(v => (
            <button key={v.id} role="radio" aria-checked={s.variant === v.id} onClick={() => { s.setVariant(v.id); setOpen(false) }}
              className={cx('w-full rounded-md border px-2.5 py-2 text-left transition', s.variant === v.id ? 'border-primary/40 bg-primary/5' : 'border-transparent hover:bg-accent')}>
              <div className="text-[12.5px] font-medium">{v.label}</div>
              <div className="text-[11.5px] text-muted-foreground">{v.hint}</div>
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between border-t pt-3">
          <ToggleGroup type="single" value={String(s.speed)} onValueChange={v => v && s.setSpeed(Number(v))} variant="outline" size="sm" aria-label="Speed">
            <ToggleGroupItem value="1" className="h-7 px-2 text-[11.5px]">1×</ToggleGroupItem>
            <ToggleGroupItem value="2" className="h-7 px-2 text-[11.5px]">2×</ToggleGroupItem>
          </ToggleGroup>
          <Button size="sm" variant="secondary" onClick={() => { s.restart(); setOpen(false) }}><RotateCcw />Restart</Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
