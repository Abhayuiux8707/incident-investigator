import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, Bell, Boxes, ChevronsUpDown, FlaskConical, Gauge, House, Moon, RotateCcw, Send, Settings, Sun } from 'lucide-react'
import { useScenario, type Scenario } from './engine'
import { BASE_RECALL, OTHER_INCIDENTS, VARIANTS, fmt, hourToDate, type TZ } from './data'
import { Timeline } from './components/Timeline'
import { Causes, Coverage } from './components/Causes'
import { AgentPanel } from './components/AgentPanel'
import { AgentLauncher } from './components/AgentLauncher'
import { ApprovalSheet, DecisionRoom } from './components/Decision'
import { PastIncidentPage } from './components/PastIncident'
import { ModelsPage, MonitoringPage } from './components/ModelPages'
import { AuditTable, Execution, Resolution } from './components/Outcome'
import { Spotlight } from './components/Spotlight'
import { HomePage, IncidentsPage } from './components/Home'
import { DriftChart, RecommendCard, Section } from './components/Reasoning'
import { Button, cx, useMedia } from './ui'
import { useTheme } from './theme'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

import { TooltipProvider } from '@/components/ui/tooltip'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger } from '@/components/ui/sidebar'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

const PANEL_W = 400

export default function App() {
  const s = useScenario()
  const tz: TZ = 'IST'
  const [preview, setPreview] = useState<string | null>(null)
  const openPast = (id: string) => { setPreview(id); setPage('past') }
  const [theme, setTheme] = useTheme()
  // Wide screens: the assistant docks beside the work. Narrower: it slides over the page.
  const canDock = useMedia('(min-width: 1200px)')
  const roomy = useMedia('(min-width: 1600px)')
  const [navOpen, setNavOpen] = useState(true)
  // While the assistant is open on mid-size screens, the sidebar folds to icons to give the work room.
  useEffect(() => { if (!roomy) setNavOpen(!s.panelOpen) }, [s.panelOpen, roomy])
  const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light')
  // Maya lands on Home, where alerts are listed. Anything the assistant points at
  // (a walkthrough step, a fix option, an approval) takes her into the incident.
  const [page, setPage] = useState<Page>('home')
  const sig = `${s.spot?.n ?? ''}|${s.view}|${s.approvalOpen}`
  const lastSig = useRef(sig)
  useEffect(() => { if (sig !== lastSig.current) { lastSig.current = sig; if (s.spot || s.approvalOpen || s.view !== 'investigation') setPage('incident') } }, [sig, s.spot, s.approvalOpen, s.view])
  const openIncident = () => setPage('incident')
  useEffect(() => { document.title = page === 'incident' ? 'INC-2041 · Fraud model precision dropped' : `${CRUMB[page]} · Model monitoring` }, [page])

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider open={navOpen} onOpenChange={setNavOpen} className="h-svh overflow-hidden" style={{ '--sidebar-width': '16rem' } as React.CSSProperties}>
        <AppSidebar s={s} page={page} onPage={setPage} theme={theme} onTheme={toggleTheme} />
        <SidebarInset className="@container min-w-0 overflow-hidden">
          <SiteHeader page={page} onPage={setPage} past={preview} />
          <div className="min-h-0 flex-1 overflow-y-auto">
            {page === 'home' && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><HomePage s={s} onOpen={openIncident} onPreview={openPast} onAllIncidents={() => setPage('incidents')} /></div>}
            {page === 'incidents' && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><IncidentsPage s={s} onOpen={openIncident} onPreview={openPast} /></div>}
            {page === 'past' && preview && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><PastIncidentPage id={preview} onBack={() => setPage('incidents')} /></div>}
            {page === 'models' && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><ModelsPage s={s} onOpenIncident={openIncident} /></div>}
            {page === 'monitoring' && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><MonitoringPage s={s} /></div>}
            {page === 'incident' && <>
            <PageHeader s={s} onBack={() => setPage('incidents')} />
            <div className="max-w-[1600px] space-y-5 px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12">
              <AnimatePresence mode="wait">
                <motion.div key={s.view + (s.stage === 'reopened' ? 'r' : '')} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="space-y-5">
                  {s.view === 'investigation' && <InvestigationView s={s} tz={tz} />}
                  {s.view === 'decision' && (
                    <>
                      {s.stage === 'executing' || s.stage === 'monitoring' || s.stage === 'reopened' ? <Execution s={s} /> : <DecisionRoom s={s} />}
                    </>
                  )}
                  {s.view === 'resolution' && <Resolution s={s} tz={tz} />}
                  {s.view === 'audit' && <AuditTable s={s} tz={tz} />}
                </motion.div>
              </AnimatePresence>
            </div>
            </>}
          </div>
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
    </TooltipProvider>
  )
}

// ------------------------------------------------------------------ chrome (shadcn Sidebar, dashboard-01 pattern)
// The sidebar only navigates. Alerts live on Home, and account things (theme, settings)
// live in the account menu at the bottom, so the rail stays quiet.
type Page = 'home' | 'incidents' | 'incident' | 'past' | 'models' | 'monitoring'
const NAV: { I: typeof House; l: string; p: Page }[] = [
  { I: House, l: 'Home', p: 'home' },
  { I: Bell, l: 'Incidents', p: 'incidents' },
  { I: Boxes, l: 'Models', p: 'models' },
  { I: Gauge, l: 'Monitoring', p: 'monitoring' },
]
const activeCls = 'data-[active=true]:bg-primary/10 data-[active=true]:text-primary data-[active=true]:font-medium'

function AppSidebar({ s, page, onPage, theme, onTheme }: { s: Scenario; page: Page; onPage: (p: Page) => void; theme: string; onTheme: () => void }) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Model monitoring" onClick={() => onPage('home')}>
              <div className="grid size-8 shrink-0 place-items-center rounded-md bg-foreground text-sm font-bold text-background">M</div>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold">Model monitoring</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="[scrollbar-width:thin]">
        <SidebarGroup className="px-3 py-3">
          <SidebarMenu className="gap-1.5">
            {NAV.map(({ I, l, p }) => {
              const active = page === p || (p === 'incidents' && page === 'incident')
              return (
                <SidebarMenuItem key={l}>
                  <SidebarMenuButton tooltip={l} isActive={active} aria-current={active ? 'page' : undefined} onClick={() => onPage(p)} className={cx('h-9 px-2.5 text-[13.5px] [&>svg]:size-[18px]', activeCls)}><I /><span>{l}</span></SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" tooltip="Maya · account" className="data-[state=open]:bg-sidebar-accent">
                  <Avatar className="size-8 rounded-md"><AvatarFallback className="rounded-md bg-warn-soft text-xs font-semibold text-warn">M</AvatarFallback></Avatar>
                  <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate text-sm font-medium">Maya</span>
                    <span className="truncate text-xs text-muted-foreground">Data scientist · Fraud</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Signed in as Maya</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onTheme}>{theme === 'light' ? <Moon /> : <Sun />}{theme === 'light' ? 'Dark theme' : 'Light theme'}</DropdownMenuItem>
                <DropdownMenuItem><Settings />Settings</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger><FlaskConical />Demo scenario</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-72">
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Prototype · simulated data</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={s.variant} onValueChange={v => s.setVariant(v as typeof s.variant)}>
                      {VARIANTS.map(v => (
                        <DropdownMenuRadioItem key={v.id} value={v.id} className="items-start">
                          <div><div className="text-[13px]">{v.label}</div><div className="text-[11.5px] text-muted-foreground">{v.hint}</div></div>
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => s.setSpeed(s.speed === 1 ? 2 : 1)}><Gauge />Speed: {s.speed}× (switch to {s.speed === 1 ? 2 : 1}×)</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => s.restart()}><RotateCcw />Restart demo</DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

// The global bar carries only where you are. Page actions live with the page.
const CRUMB: Record<Page, string> = { home: 'Home', incidents: 'Incidents', incident: 'INC-2041', past: 'Past incident', models: 'Models', monitoring: 'Monitoring' }
function SiteHeader({ page, onPage, past }: { page: Page; onPage: (p: Page) => void; past: string | null }) {
  const pi = OTHER_INCIDENTS.find(x => x.id === past)
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4 @3xl:px-6 @6xl:px-12">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap whitespace-nowrap">
          <BreadcrumbItem className="hidden @lg:inline-flex">
            {page === 'home' ? <BreadcrumbPage>Card fraud · Production</BreadcrumbPage> : <BreadcrumbLink asChild><button onClick={() => onPage('home')}>Card fraud · Production</button></BreadcrumbLink>}
          </BreadcrumbItem>
          {page === 'incident' && <>
            <BreadcrumbSeparator className="hidden @lg:block" />
            <BreadcrumbItem><BreadcrumbLink asChild><button onClick={() => onPage('incidents')}>Incidents</button></BreadcrumbLink></BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate"><span className="font-mono text-[13px]">INC-2041</span><span className="hidden text-muted-foreground @2xl:inline"> · Fraud model precision dropped</span></BreadcrumbPage></BreadcrumbItem>
          </>}
          {page === 'past' && pi && <>
            <BreadcrumbSeparator className="hidden @lg:block" />
            <BreadcrumbItem><BreadcrumbLink asChild><button onClick={() => onPage('incidents')}>Incidents</button></BreadcrumbLink></BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate"><span className="font-mono text-[13px]">{pi.code}</span><span className="hidden text-muted-foreground @2xl:inline"> · {pi.title}</span></BreadcrumbPage></BreadcrumbItem>
          </>}
          {page !== 'incident' && page !== 'past' && page !== 'home' && <>
            <BreadcrumbSeparator className="hidden @lg:block" />
            <BreadcrumbItem><BreadcrumbPage>{CRUMB[page]}</BreadcrumbPage></BreadcrumbItem>
          </>}
          {page === 'home' && <BreadcrumbItem className="@lg:hidden"><BreadcrumbPage>Home</BreadcrumbPage></BreadcrumbItem>}
        </BreadcrumbList>
      </Breadcrumb>
    </header>
  )
}


function PageHeader({ s, onBack }: { s: Scenario; onBack: () => void }) {
  const steps = ['Detect', 'Investigate', 'Decide', 'Approve', 'Monitor', 'Resolve']
  const idx = { investigating: 1, findings: 1, reopened: 1, decision: 2, executing: 3, monitoring: 4, resolved: 5 }[s.stage] + (s.stage === 'resolved' ? 1 : 0)
  const tabs: { id: Scenario['view']; label: string; enabled: boolean }[] = [
    { id: 'investigation', label: 'Investigation', enabled: true },
    { id: 'decision', label: 'Fix options', enabled: s.approved.length > 0 || ['decision', 'executing', 'monitoring', 'reopened'].includes(s.stage) },
    { id: 'resolution', label: 'Outcome', enabled: s.stage === 'resolved' },
    { id: 'audit', label: `Audit log · ${s.audit.length}`, enabled: true },
  ]
  return (
    <div className="border-b bg-background">
      <div className="max-w-[1600px] px-4 pt-6 @3xl:px-6 @6xl:px-12">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 items-start gap-2">
            <Button variant="ghost" size="sm" className="-ml-2 mt-0.5 size-8 p-0" onClick={onBack} aria-label="Back to incidents" title="Back to incidents"><ChevronLeft className="size-5" /></Button>
            <div className="min-w-0">
            <h1 className="text-[22px] font-semibold tracking-tight @3xl:text-2xl">Fraud model precision dropped</h1>
            <p className="mt-1 text-sm text-muted-foreground">fraud-score-v4.2 · real-time card scoring · Owner: <span className="text-foreground">Maya (you)</span></p>
            </div>
          </div>
          <Progress steps={steps} idx={idx} bad={s.stage === 'reopened'} />
        </div>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <Tabs value={s.view} onValueChange={v => s.setView(v as Scenario['view'])}>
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
  const kpis: { k: string; v: string; sub: string; tone?: 'bad' }[] = [
    { k: 'Precision', v: '83.0%', sub: 'Down from 91.1%', tone: 'bad' },
    { k: 'Good transactions flagged', v: '~1,900 a day', sub: 'Fraud Ops reviews up 89%' },
    { k: 'Fraud caught', v: `${BASE_RECALL}%`, sub: 'Unchanged' },
    { k: 'Started', v: s.revealed ? fmt(hourToDate(14.17), tz) : 'Finding…', sub: '55 hours ago, still ongoing' },
  ]
  return (
    <div className="rounded-lg border bg-card p-5 shadow-xs">
      <div className="flex items-center gap-2 text-[12px] font-medium text-bad"><span className="size-1.5 rounded-full bg-bad pulse-dot" />High impact</div>
      <p className="mt-1.5 max-w-[68ch] text-[15px] font-medium leading-snug text-foreground">The model is flagging too many good transactions as fraud. Real fraud is still caught at the normal rate.</p>
      <dl className="mt-5 grid grid-cols-1 gap-3 @lg:grid-cols-2 @4xl:grid-cols-4">
        {kpis.map(i => (
          <div key={i.k} className={cx('min-w-0 rounded-md bg-muted/60 px-4 py-3.5')}>
            <dt className="text-[12px] text-muted-foreground">{i.k}</dt>
            <dd className={cx('mt-1 text-[22px] font-semibold leading-tight tracking-tight tabular-nums', i.tone === 'bad' ? 'text-bad' : 'text-foreground')}>{i.v}</dd>
            <dd className="mt-1 text-[12px] text-muted-foreground">{i.sub}</dd>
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




