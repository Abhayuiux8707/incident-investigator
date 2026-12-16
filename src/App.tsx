import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeftRight, ChevronLeft, Eye, Loader2, CircleHelp, ScrollText, ShieldCheck, Bell, Boxes, ChevronsUpDown, Layers, Gauge, House, Moon, RotateCcw, Send, Settings, Sun } from 'lucide-react'
import { useScenario, SAVE_KEY, type Scenario } from './engine'
import { BASE_RECALL, OTHER_INCIDENTS, SOURCE_ORDER, VARIANTS, fmt, hourToDate, type TZ } from './data'
import { Timeline } from './components/Timeline'
import { Causes, Coverage } from './components/Causes'
import { AgentPanel } from './components/AgentPanel'
import { AgentLauncher, NudgeStack } from './components/AgentLauncher'
import { ApprovalSheet, DecisionRoom } from './components/Decision'
import { PastIncidentPage } from './components/PastIncident'
import { ModelsPage, MonitoringPage } from './components/ModelPages'
import { AuditTable, Execution, Resolution } from './components/Outcome'
import { Spotlight } from './components/Spotlight'
import { ToolDock, TOOLS, type ToolId } from './components/ToolDock'
import { HomePage, IncidentsPage } from './components/Home'
import { MailScreen } from './components/Mail'
import { ProductTour, TOUR } from './components/ProductTour'

const APP_KEY = 'mm-app'
import { DriftChart, RecommendCard, Section } from './components/Reasoning'
import { AgentMark, Button, Pill, PlatformMark, SOURCE_LABEL, cx, useMedia } from './ui'
import { useTheme } from './theme'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarSeparator, SidebarTrigger } from '@/components/ui/sidebar'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

const PANEL_W = 400
const TOOL_TIP: Record<ToolId, string> = { notebook: 'Jupyter notebook, with every query Tera ran', vscode: 'Code editor, on the fraud-model repo', sql: 'SQL editor on Teradata' }
const TOOL_W = 600
type Tool = ToolId | null

export default function App({ onExit }: { onExit?: () => void } = {}) {
  const s = useScenario()
  const tz: TZ = 'IST'
  const [preview, setPreview] = useState<string | null>(null)
  const openPast = (id: string) => { setPreview(id); setPage('past') }
  const [theme, setTheme] = useTheme()
  // Tera always docks beside the work so you can keep working; only phones get an overlay.
  const canDock = useMedia('(min-width: 768px)')
  const roomy = useMedia('(min-width: 1600px)')
  const [navOpen, setNavOpen] = useState(true)
  // While Tera is open on mid-size screens, the sidebar folds to icons to give the work room.
  // Notebook or SQL editor, docked beside the work like Tera.
  const [tool, setTool] = useState<Tool>(null)
  // Docked panes are resizable from their left edge, like an editor's split view.
  const [toolW, setToolW] = useState(TOOL_W)
  const [panelW, setPanelW] = useState(PANEL_W)
  const [dragging, setDragging] = useState(false)
  useEffect(() => { if (!roomy) setNavOpen(!s.panelOpen && !tool) }, [s.panelOpen, roomy, tool])
  const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light')
  // Maya lands on Home, where alerts are listed. Anything Tera points at
  // (a walkthrough step, a fix option, an approval) takes her into the incident.
  // The story starts in Maya's inbox on Monday morning; the alert email's button opens the incident.
  // A refresh keeps you where you were (this tab only); Restart prototype goes back to the inbox and the guide.
  const [saved] = useState(() => { try { return JSON.parse(sessionStorage.getItem(APP_KEY) ?? 'null') as { page: Page; tour: number | null } | null } catch { return null } })
  const [page, setPage] = useState<Page>(saved?.page ?? 'mail')
  const [opening, setOpening] = useState(false)
  // The guide runs on a fresh start. Mid-guide in the console, a refresh picks it up at the same step.
  const [tour, setTour] = useState<number | null>(!saved ? 0 : saved.tour !== null && saved.page !== 'mail' && TOUR[saved.tour]?.page === 'app' ? saved.tour : saved.page === 'mail' && saved.tour !== null ? 0 : null)
  useEffect(() => { if (saved && saved.page !== 'mail') s.resume() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { sessionStorage.setItem(APP_KEY, JSON.stringify({ page, tour })) }, [page, tour])
  const restartPrototype = () => {
    // Restart replays this approach from Maya's inbox; Switch approaches goes back to the chooser.
    sessionStorage.removeItem(SAVE_KEY); s.restart(); setTool(null); setPage('mail'); setTour(0)
  }
  const switchApproach = () => { sessionStorage.removeItem(SAVE_KEY); onExit?.() }
  // Ending the guide sends Tera home to Ask Tera, where it says it's there when needed.
  const greetRef = useRef(false)
  const sayHome = () => s.greet('I’m right here whenever you need me')
  const endTour = () => {
    setTour(null)
    if (page === 'incident' && !opening) sayHome(); else greetRef.current = true
  }
  const startTour = () => { setPage('mail'); setTour(0) }
  const tourEl = (where: 'mail' | 'app' | 'opening') => <ProductTour step={tour} page={where} onStep={setTour} onEnd={endTour} />
  const sig = `${s.spot?.n ?? ''}|${s.view}|${s.approvalOpen}`
  const lastSig = useRef(sig)
  useEffect(() => { if (sig !== lastSig.current) { lastSig.current = sig; if (s.spot || s.approvalOpen || s.view !== 'investigation') setPage('incident') } }, [sig, s.spot, s.approvalOpen, s.view])
  const openIncident = () => setPage('incident')
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => { document.title = page === 'mail' ? 'Inbox (2) · Gmail' : page === 'incident' ? 'INC-2041 · Fraud model precision dropped' : `${CRUMB[page]} · Model monitoring` }, [page])

  // Tera starts fresh the moment she opens the incident, so she sees it working.
  if (opening) return <>{<OpeningScreen />}{tourEl('opening')}</>
  if (page === 'mail') return <><MailScreen onOpenIncident={() => {
    // A short hand-off screen, so it's clear the link is taking her into the monitoring platform.
    setOpening(true)
    window.setTimeout(() => {
      s.restart(); setPage('incident'); setOpening(false)
      if (greetRef.current) { greetRef.current = false; window.setTimeout(sayHome, 900) }
    }, 1400)
  }} />{tourEl('mail')}</>

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider open={navOpen} onOpenChange={setNavOpen} className="h-svh overflow-hidden" style={{ '--sidebar-width': '16rem' } as React.CSSProperties}>
        <AppSidebar s={s} page={page} onPage={setPage} theme={theme} onTheme={toggleTheme} onRestart={restartPrototype} onSwitch={onExit ? switchApproach : undefined} />
        <SidebarInset className="@container min-w-0 overflow-hidden">
          <SiteHeader page={page} onPage={setPage} past={preview} />
          <div className="relative flex min-h-0 flex-1">
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
            {page === 'home' && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><HomePage s={s} onOpen={openIncident} onPreview={openPast} onAllIncidents={() => setPage('incidents')} onPage={setPage} /></div>}
            {page === 'incidents' && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><IncidentsPage s={s} onOpen={openIncident} onPreview={openPast} /></div>}
            {page === 'past' && preview && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><PastIncidentPage id={preview} onBack={() => setPage('incidents')} /></div>}
            {page === 'models' && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><ModelsPage s={s} onOpenIncident={openIncident} /></div>}
            {page === 'audit' && <div className="max-w-[1600px] space-y-6 px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><div><h1 className="text-[22px] font-semibold tracking-tight @3xl:text-2xl">Audit log</h1><p className="mt-1 text-sm text-muted-foreground">Every read, decision and change by Tera and people, in order. Read-only, and exported with the incident report.</p></div><AuditTable s={s} tz={tz} /></div>}
            {page === 'monitoring' && <div className="max-w-[1600px] px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12"><MonitoringPage s={s} /></div>}
            {page === 'incident' && <>
            <PageHeader s={s} onBack={() => setPage('incidents')} />
            {/* during a walkthrough, extra room below lets even the last section scroll to the centre */}
            <div className="max-w-[1600px] space-y-5 px-4 pt-6 pb-28 @3xl:px-6 @6xl:px-12" style={s.spot ? { paddingBottom: '60vh' } : undefined}>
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
            </>}
          </div>
          <Island s={s} page={page} quiet={tour !== null} onOpenIncident={openIncident} onTop={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })} />
          </div>
        </SidebarInset>

        {canDock ? (
          <motion.div initial={false} animate={{ width: tool ? toolW : 0 }} transition={dragging ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 36 }}
            className="relative h-svh shrink-0 overflow-hidden" aria-hidden={!tool}>
            {tool && <Resizer label="Resize tools" width={toolW} min={380} max={960} onChange={setToolW} onDrag={setDragging} />}
            <div className="h-full" style={{ width: toolW }}>
              {tool && <ToolDock tab={tool} onTab={setTool} onClose={() => setTool(null)} />}
            </div>
          </motion.div>
        ) : tool && (
          <div className="fixed inset-0 z-40 bg-background">
            <ToolDock tab={tool} onTab={setTool} onClose={() => setTool(null)} />
          </div>
        )}
        {canDock ? (
          <motion.div initial={false} animate={{ width: s.panelOpen ? panelW : 0 }} transition={dragging ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 36 }}
            className="relative z-10 h-svh shrink-0 overflow-hidden" aria-hidden={!s.panelOpen}>
            {s.panelOpen && <Resizer label="Resize Tera panel" width={panelW} min={340} max={640} onChange={setPanelW} onDrag={setDragging} />}
            <div className="h-full" style={{ width: panelW }}>
              <AgentPanel s={s} tz={tz} />
            </div>
          </motion.div>
        ) : (
          <AnimatePresence>
            {s.panelOpen && (
              <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 36 }}
                className="fixed inset-y-0 right-0 z-40 w-full shadow-float sm:w-[400px] md:right-12">
                <AgentPanel s={s} tz={tz} />
              </motion.div>
            )}
          </AnimatePresence>
        )}
        <aside aria-label="Tools" data-tour="tools" className="hidden h-svh w-12 shrink-0 flex-col items-center gap-1 border-l bg-background pt-3 md:flex">
          <Tooltip><TooltipTrigger asChild>
            <Button variant="ghost" size="sm" className="size-8 p-0 text-muted-foreground" aria-label="Help: replay the product tour" data-tour="help" onClick={startTour}><CircleHelp className="size-[18px]" /></Button>
          </TooltipTrigger><TooltipContent side="left">Replay the product tour</TooltipContent></Tooltip>
          <span aria-hidden className="my-1 h-px w-6 bg-border" />
          {TOOLS.map(t => (
            <Tooltip key={t.id}><TooltipTrigger asChild>
              <Button variant="ghost" size="sm" aria-label={TOOL_TIP[t.id]} aria-pressed={tool === t.id} onClick={() => setTool(cur => (cur === t.id ? null : t.id))}
                className={cx('size-8 p-0 hover:text-foreground', tool === t.id ? 'bg-muted text-foreground' : 'text-muted-foreground')}><t.icon className="size-[18px]" /></Button>
            </TooltipTrigger><TooltipContent side="left">{TOOL_TIP[t.id]}</TooltipContent></Tooltip>
          ))}
        </aside>
      </SidebarProvider>

      <AgentLauncher s={s} />
      <Spotlight s={s} />
      <ApprovalSheet s={s} />
      <RaviDraft s={s} />
      {tourEl('app')}
    </TooltipProvider>
  )
}

// ------------------------------------------------------------------ chrome (shadcn Sidebar, dashboard-01 pattern)
// The sidebar only navigates. Alerts live on Home, and account things (theme, settings)
// live in the account menu at the bottom, so the rail stays quiet.
export type Page = 'mail' | 'home' | 'incidents' | 'incident' | 'past' | 'models' | 'monitoring' | 'audit'
const NAV: { I: typeof House; l: string; p: Page }[] = [
  { I: House, l: 'Overview', p: 'home' },
  { I: Bell, l: 'Incidents', p: 'incidents' },
  { I: Boxes, l: 'Models', p: 'models' },
  { I: Gauge, l: 'Monitoring', p: 'monitoring' },
]
const activeCls = 'data-[active=true]:bg-primary/10 data-[active=true]:text-primary data-[active=true]:font-medium'

function AppSidebar({ s, page, onPage, theme, onTheme, onRestart, onSwitch }: { s: Scenario; page: Page; onPage: (p: Page) => void; theme: string; onTheme: () => void; onRestart: () => void; onSwitch?: () => void }) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="flex-row items-center group-data-[collapsible=icon]:flex-col">
        <SidebarMenu className="min-w-0 flex-1">
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Model monitoring" onClick={() => onPage('home')}>
              <PlatformMark size={32} />
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold">Model monitoring</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarTrigger className="size-8 shrink-0 text-muted-foreground" />
      </SidebarHeader>

      <SidebarContent className="overflow-x-hidden [scrollbar-width:thin]">
        <SidebarGroup className="px-3 py-3 group-data-[collapsible=icon]:px-2">
          <SidebarMenu className="gap-1.5">
            {NAV.map(({ I, l, p }) => {
              const active = page === p || (p === 'incidents' && page === 'incident')
              return (
                <SidebarMenuItem key={l}>
                  <SidebarMenuButton tooltip={l} isActive={active} aria-current={active ? 'page' : undefined} onClick={() => onPage(p)} className={cx('h-9 px-2.5 text-[15px] [&>svg]:size-[18px]', activeCls)}><I /><span>{l}</span></SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup className="px-3 py-0 group-data-[collapsible=icon]:px-2">
          <SidebarGroupLabel className="px-2.5 text-[12px] font-medium tracking-wide uppercase">Governance</SidebarGroupLabel>
          <SidebarMenu className="gap-1.5">
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Audit log" isActive={page === 'audit'} aria-current={page === 'audit' ? 'page' : undefined} onClick={() => onPage('audit')} className={cx('h-9 px-2.5 text-[15px] [&>svg]:size-[18px]', activeCls)}><ScrollText /><span>Audit log</span></SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup className="mt-auto px-3 py-3 group-data-[collapsible=icon]:px-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton data-tour="scenarios" tooltip="Demo scenarios" className="h-9 px-2.5 text-[15px] text-muted-foreground data-[state=open]:bg-sidebar-accent [&>svg]:size-[18px]">
                    <Layers /><span>Demo scenarios</span><ChevronsUpDown className="ml-auto size-4!" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start" className="w-72">
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Prototype · simulated data</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={s.variant} onValueChange={v => s.setVariant(v as typeof s.variant)}>
                      {VARIANTS.map(v => (
                        <DropdownMenuRadioItem key={v.id} value={v.id} className="items-start">
                          <div><div className="text-[14px]">{v.label}</div><div className="text-[12.5px] text-muted-foreground">{v.hint}</div></div>
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => s.setSpeed(s.speed === 1 ? 2 : 1)}><Gauge />Speed: {s.speed}× (switch to {s.speed === 1 ? 2 : 1}×)</DropdownMenuItem>
                  </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
            {onSwitch && (
              <SidebarMenuItem>
                <SidebarMenuButton tooltip="Switch approaches" onClick={onSwitch} className="h-9 px-2.5 text-[15px] text-muted-foreground [&>svg]:size-[18px]">
                  <ArrowLeftRight /><span>Switch approaches</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Restart prototype" onClick={onRestart} className="h-9 px-2.5 text-[15px] text-muted-foreground [&>svg]:size-[18px]">
                <RotateCcw /><span>Restart prototype</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarSeparator className="mx-3 data-[orientation=horizontal]:w-auto" />

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" tooltip="Maya · account" className="data-[state=open]:bg-sidebar-accent">
                  <Avatar className="size-8 rounded-lg"><AvatarFallback className="rounded-lg text-xs font-medium">M</AvatarFallback></Avatar>
                  <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate text-sm font-medium">Maya</span>
                    <span className="truncate text-xs text-muted-foreground">Data scientist</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Signed in as Maya</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onTheme}>{theme === 'light' ? <Moon /> : <Sun />}{theme === 'light' ? 'Dark theme' : 'Light theme'}</DropdownMenuItem>
                <DropdownMenuItem><Settings />Settings</DropdownMenuItem>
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
const CRUMB: Record<Page, string> = { mail: 'Inbox', home: 'Overview', incidents: 'Incidents', incident: 'INC-2041', past: 'Past incident', models: 'Models', monitoring: 'Monitoring', audit: 'Audit log' }
function SiteHeader({ page, onPage, past }: { page: Page; onPage: (p: Page) => void; past: string | null }) {
  const pi = OTHER_INCIDENTS.find(x => x.id === past)
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4 @3xl:px-6 @6xl:px-12">
      <SidebarTrigger className="-ml-1 md:hidden" />
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4 md:hidden" />
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap whitespace-nowrap">
          <BreadcrumbItem className="hidden @lg:inline-flex">
            <BreadcrumbLink asChild><button onClick={() => onPage('home')}>Card fraud · Production</button></BreadcrumbLink>
          </BreadcrumbItem>
          {page === 'incident' && <>
            <BreadcrumbSeparator className="hidden @lg:block" />
            <BreadcrumbItem><BreadcrumbLink asChild><button onClick={() => onPage('incidents')}>Incidents</button></BreadcrumbLink></BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate"><span className="font-mono text-[14px]">INC-2041</span><span className="hidden text-muted-foreground @2xl:inline"> · Fraud model precision dropped</span></BreadcrumbPage></BreadcrumbItem>
          </>}
          {page === 'past' && pi && <>
            <BreadcrumbSeparator className="hidden @lg:block" />
            <BreadcrumbItem><BreadcrumbLink asChild><button onClick={() => onPage('incidents')}>Incidents</button></BreadcrumbLink></BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate"><span className="font-mono text-[14px]">{pi.code}</span><span className="hidden text-muted-foreground @2xl:inline"> · {pi.title}</span></BreadcrumbPage></BreadcrumbItem>
          </>}
          {page !== 'incident' && page !== 'past' && page !== 'home' && <>
            <BreadcrumbSeparator className="hidden @lg:block" />
            <BreadcrumbItem><BreadcrumbPage>{CRUMB[page]}</BreadcrumbPage></BreadcrumbItem>
          </>}
          {page === 'home' && <><BreadcrumbSeparator className="hidden @lg:block" /><BreadcrumbItem><BreadcrumbPage>Overview</BreadcrumbPage></BreadcrumbItem></>}
        </BreadcrumbList>
      </Breadcrumb>
    </header>
  )
}


const STEPS = ['Detect', 'Investigate', 'Decide', 'Approve', 'Monitor', 'Resolve']
const stageIdx = (s: Scenario) => ({ investigating: 1, findings: 1, reopened: 1, decision: 2, executing: 3, monitoring: 4, resolved: 5 }[s.stage] + (s.stage === 'resolved' ? 1 : 0))
export const viewTabs = (s: Scenario): { id: Scenario['view']; label: string; enabled: boolean }[] => [
  { id: 'investigation', label: 'Investigation', enabled: true },
  { id: 'decision', label: 'Fix options', enabled: s.approved.length > 0 || ['decision', 'executing', 'monitoring', 'reopened'].includes(s.stage) },
  { id: 'resolution', label: 'Outcome', enabled: s.stage === 'resolved' },
]
// The one next step for the incident, shared by the page header and the floating island.
export function NextAction({ s, size }: { s: Scenario; size?: 'sm' }) {
  if (s.stage === 'findings' && s.view !== 'investigation') return <Button size={size} variant="primary" onClick={() => s.act('options')} disabled={!!s.busy}>See fix options</Button>
  if (s.stage === 'decision' && s.view !== 'decision') return <Button size={size} variant="primary" onClick={() => s.setView('decision')}>Go to fix options</Button>
  if (s.stage === 'decision' && s.view === 'decision' && !s.approvalOpen) return <Button size={size} variant="primary" onClick={() => s.act('approve-request')}><ShieldCheck />Review and approve</Button>
  return null
}

function PageHeader({ s, onBack }: { s: Scenario; onBack: () => void }) {
  const tabs = viewTabs(s)
  return (
    <div className="border-b bg-background">
      <div className="max-w-[1600px] px-4 pt-6 @3xl:px-6 @6xl:px-12">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 items-start gap-2">
            <Button variant="ghost" size="sm" className="-ml-2 mt-0.5 size-8 p-0" onClick={onBack} aria-label="Back to incidents" title="Back to incidents"><ChevronLeft className="size-5" /></Button>
            <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[22px] font-semibold tracking-tight @3xl:text-2xl">Fraud model precision dropped</h1>
              {s.stage === 'resolved' ? <Pill tone="ok">Resolved</Pill> : <Pill tone="bad">High impact</Pill>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">fraud-score-v4.2 · Alerted Mon 08:31</p>
            </div>
          </div>
            <NextAction s={s} />
        </div>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <Tabs value={s.view} onValueChange={v => s.setView(v as Scenario['view'])}>
            <TabsList variant="line" aria-label="Views" data-tour="stages" className="h-auto gap-5 p-0">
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

// ------------------------------------------------------------------ floating island
// Always at the bottom of the workspace: where things stand, the views, a few everyday tools,
// and Tera. Tera's notes rise out of it. (Phones keep the floating Tera mark instead.)
const NEXT: Record<Scenario['stage'], string> = {
  investigating: 'Tera is checking the sources', findings: 'Next: review the cause, then pick a fix', reopened: 'Next: review what Tera missed',
  decision: 'Next: pick a fix and approve it', executing: 'Applying your approved fix', monitoring: 'Watching recovery for 2 hours', resolved: 'Done: the report is ready',
}
function Island({ s, page, quiet, onOpenIncident, onTop }: { s: Scenario; page: Page; quiet: boolean; onOpenIncident: () => void; onTop: () => void }) {
  const idx = stageIdx(s)
  const done = idx >= STEPS.length
  const onIncident = page === 'incident'
  const open = s.stage !== 'resolved'
  const sep = <span aria-hidden className="mx-0.5 h-6 w-px shrink-0 bg-border" />
  return (
    <>
    <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 hidden flex-col items-center gap-3 px-4 md:flex">
      <div role="toolbar" aria-label="Workspace shortcuts"
        className="pointer-events-auto flex max-w-full items-center gap-1 rounded-xl border bg-popover/90 p-1.5 shadow-float backdrop-blur-xl">
        {/* where things stand */}
        {onIncident ? (
          <Tooltip><TooltipTrigger asChild>
            <button onClick={onTop} className="flex h-8 shrink-0 items-center gap-2 rounded-md px-2.5 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              aria-label={`${done ? 'Resolved' : `${STEPS[idx]}, step ${idx + 1} of ${STEPS.length}`}. ${NEXT[s.stage]}`}>
              <span className="flex gap-0.5">{STEPS.map((st, i) => <span key={st} className={cx('h-1 w-2.5 rounded-full', i < idx ? 'bg-primary' : i === idx ? (s.stage === 'reopened' ? 'bg-bad' : 'bg-primary/40') : 'bg-muted-foreground/20')} />)}</span>
              <span className="text-[13px] whitespace-nowrap text-foreground">{done ? 'Resolved' : <>{STEPS[idx]} <span className="text-muted-foreground">· {idx + 1}/{STEPS.length}</span></>}</span>
            </button>
          </TooltipTrigger><TooltipContent side="top">{NEXT[s.stage]}</TooltipContent></Tooltip>
        ) : (
          <button onClick={open ? onOpenIncident : undefined} className="flex h-8 shrink-0 items-center gap-2 rounded-md px-2.5 text-[13px] whitespace-nowrap hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <span className={cx('size-2 rounded-full', open ? 'bg-bad' : 'bg-ok')} aria-hidden />
            <span className="text-foreground">{open ? '1 open incident' : 'All models healthy'}</span>
            <span className="hidden text-muted-foreground @3xl:inline">· watching 5 models</span>
          </button>
        )}

        {onIncident && <span className="hidden items-center gap-1 @4xl:flex">{sep}
          {viewTabs(s).map(t => (
            <button key={t.id} disabled={!t.enabled} onClick={() => { s.setView(t.id); onTop() }} aria-pressed={s.view === t.id}
              className={cx('h-8 shrink-0 rounded-md px-2.5 text-[13px] whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-40',
                s.view === t.id ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground')}>{t.label}</button>
          ))}
        </span>}

        {sep}

        {/* Tera. Its notes rise out of this button, with a pointer back at it. */}
        <span className="relative shrink-0">
        <div className="absolute bottom-full mb-3.5" style={{ right: 'calc(50% - 44px)' }}>{!quiet && <NudgeStack s={s} origin="calc(100% - 44px) 100%" tail={44} />}</div>
        <button data-tour="ask-tera" onClick={() => s.setPanelOpen(!s.panelOpen)} aria-expanded={s.panelOpen}
          aria-label={`${s.panelOpen ? 'Close' : 'Ask'} Tera${s.unread ? `, ${s.unread} new` : ''}${s.busy ? `. ${s.busy}` : ''}`}
          className={cx('relative flex h-8 shrink-0 items-center gap-2 overflow-hidden rounded-md px-2.5 text-[13px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
            s.panelOpen ? 'bg-muted font-medium text-foreground' : 'text-foreground hover:bg-muted/60')}>
          {s.busy && <span className="shimmer absolute inset-0" />}
          <AgentMark size={18} active={!!s.busy} />
          <span className="relative max-w-[200px] truncate">{s.busy ? `${s.busy}…` : 'Ask Tera'}</span>
          {s.unread > 0 && !s.panelOpen && <span className="relative grid h-[18px] min-w-[18px] place-items-center rounded-full bg-bad px-1 text-[11px] font-semibold text-white">{s.unread}</span>}
        </button>
        </span>
      </div>
    </div>
    </>
  )
}

// ------------------------------------------------------------------ hand-off from the email
function OpeningScreen() {
  useEffect(() => { document.title = 'Opening INC-2041 · Model monitoring' }, [])
  return (
    <div className="grid h-svh place-items-center bg-background" role="status" aria-live="polite">
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="flex flex-col items-center text-center">
        <PlatformMark size={44} />
        <div className="mt-4 text-[17px] font-semibold text-foreground">Model monitoring</div>
        <p className="mt-1 text-[14px] text-muted-foreground">Opening INC-2041 · fraud-score-v4.2</p>
        <div className="mt-6 h-1 w-48 overflow-hidden rounded-full bg-muted">
          <motion.div className="h-full rounded-full bg-primary" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 1.3, ease: [0.32, 0.72, 0, 1] }} />
        </div>
      </motion.div>
    </div>
  )
}

// ------------------------------------------------------------------ situation: how serious, in one glance
// The one place the headline numbers live. Everything below explains them.
function Situation({ s, tz }: { s: Scenario; tz: TZ }) {
  const kpis: { k: string; v: string; sub: string; tone?: 'bad' }[] = [
    { k: 'Precision', v: '83.0%', sub: 'Down from 91.1%', tone: 'bad' },
    { k: 'Extra false alerts', v: '~1,900 a day', sub: 'More than double the usual' },
    { k: 'Fraud caught', v: `${BASE_RECALL}%`, sub: 'Unchanged (early estimate)' },
    { k: 'Started', v: s.revealed ? fmt(hourToDate(14.17), tz) : 'Finding…', sub: '55 hours ago, ongoing' },
  ]
  return (
    <section aria-label="Impact" data-tour="impact" className="rounded-lg border bg-card shadow-xs">
      <p className="border-b px-5 py-3.5 text-[15px] text-foreground">The model is flagging too many good transactions as fraud. Real fraud is still caught at the normal rate.</p>
      <dl className="grid grid-cols-2 @4xl:grid-cols-4 [&>div]:border-border [&>div:nth-child(n+3)]:border-t @4xl:[&>div:nth-child(n+3)]:border-t-0 [&>div:not(:first-child)]:border-l @max-4xl:[&>div:nth-child(3)]:border-l-0">
        {kpis.map(i => (
          <div key={i.k} className="min-w-0 px-5 py-4">
            <dt className="text-[13px] text-muted-foreground">{i.k}</dt>
            <dd className={cx('mt-1 text-[22px] font-semibold leading-tight tracking-tight tabular-nums', i.tone === 'bad' ? 'text-bad' : 'text-foreground')}>{i.v}</dd>
            <dd className="mt-0.5 text-[13px] text-muted-foreground">{i.sub}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function InvestigationView({ s, tz }: { s: Scenario; tz: TZ }) {
  const blocked = (s.variant === 'low' || s.variant === 'conflict') && !s.flags.unblocked
  const top = [...s.causes].sort((a, b) => b.confidence - a.confidence).slice(0, 2)
  const read = SOURCE_ORDER.filter(id => s.sources[id] === 'done').length
  const unread = SOURCE_ORDER.filter(id => s.sources[id] === 'timeout' || s.sources[id] === 'denied')
  const fact = (k: string, v: ReactNode) => <li className="flex gap-2"><span className="w-24 shrink-0 text-muted-foreground">{k}</span><span className="min-w-0 text-foreground">{v}</span></li>
  const waiting = (t: string) => <p className="flex items-center gap-2 text-[14px] text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />{t}</p>
  return (
    <div className="space-y-4">
      <Situation s={s} tz={tz} />
      <RecommendCard s={s} />
      <Section s={s} n="1" title="Recognize" sub="What happened, when, and how big it is" state={s.revealed ? 'done' : 'working'}
        spots={['onset-gap', 'drift', 'latency']}
        summary={s.revealed ? (
          <ul className="space-y-1.5 text-[14px]">
            {fact('When', <>Started {fmt(hourToDate(14.17), tz)}, 10 minutes after a pipeline update</>)}
            {fact('What moved', <>1 of 42 inputs: merchant category, now missing for 31% of transactions</>)}
          </ul>
        ) : waiting('Lining up the timeline and comparing the model’s inputs…')}>
        <Timeline s={s} tz={tz} />
        <DriftChart s={s} />
      </Section>
      <Section s={s} n="2" title="Reason" sub="Why it happened, and how sure Tera is" state={!s.revealed ? 'working' : blocked ? 'blocked' : s.busy ? 'working' : 'done'}
        spots={['matrix', 'cause-*', 'breakdown']}
        summary={s.revealed ? (
          // One shared grid, sized to the longest cause, so the bars sit right after the text on any width.
          <ul className="grid w-fit max-w-full grid-cols-[minmax(0,max-content)_80px_auto] items-center gap-x-4 gap-y-2 text-[14px]">
            {top.map(c => (
              <li key={c.id} className="contents">
                <span className="truncate text-foreground">{c.title}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${c.confidence}%` }} /></span>
                <span className="text-right tabular-nums text-muted-foreground">{c.confidence}%</span>
              </li>
            ))}
          </ul>
        ) : waiting('Ranking the possible causes…')}>
        <Causes s={s} />
      </Section>
      <Section s={s} icon={<Eye />} title="Where Tera looked" sub="Anything it couldn’t read lowers its confidence" state={read + unread.length < SOURCE_ORDER.length ? 'working' : 'done'}
        spots={['coverage']}
        summary={
          <p className="text-[14px] text-foreground">
            {read} of {SOURCE_ORDER.length} sources read{unread.length > 0 && <span className="text-warn"> · couldn’t read {unread.map(id => SOURCE_LABEL[id]).join(', ')}</span>}
            <span className="text-muted-foreground"> · business calendar {s.flags.context ? 'added by you' : 'not connected'}</span>
          </p>
        }>
        <Coverage s={s} bare />
      </Section>
    </div>
  )
}

// ------------------------------------------------------------------ split-view handle
// Drag the left edge of a docked pane (or focus it and use ← →) to share space with the page.
function Resizer({ label, width, min, max, onChange, onDrag }: { label: string; width: number; min: number; max: number; onChange: (w: number) => void; onDrag: (d: boolean) => void }) {
  const [active, setActive] = useState(false)
  // keep at least 420px for the page itself
  const clamp = (w: number) => Math.round(Math.max(min, Math.min(max, window.innerWidth - 420 - 48, w)))
  const down = (e: React.PointerEvent) => {
    e.preventDefault()
    const x0 = e.clientX, w0 = width
    setActive(true); onDrag(true)
    document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none'
    const move = (ev: PointerEvent) => onChange(clamp(w0 - (ev.clientX - x0)))
    const up = () => {
      setActive(false); onDrag(false)
      document.body.style.cursor = ''; document.body.style.userSelect = ''
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  return (
    <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={width} aria-valuemin={min} aria-valuemax={max} tabIndex={0}
      onPointerDown={down} onDoubleClick={() => onChange(clamp((min + max) / 2))}
      onKeyDown={e => { if (e.key === 'ArrowLeft') onChange(clamp(width + 24)); if (e.key === 'ArrowRight') onChange(clamp(width - 24)) }}
      className="group absolute inset-y-0 left-0 z-20 w-2.5 cursor-col-resize outline-none">
      <span className={cx('absolute inset-y-0 left-0 w-0.5 transition-colors', active ? 'bg-primary' : 'group-hover:bg-primary/60 group-focus-visible:bg-primary')} />
    </div>
  )
}

// ------------------------------------------------------------------ dialogs
export function RaviDraft({ s }: { s: Scenario }) {
  return (
    <Dialog open={s.flags.ravi === 'drafting'} onOpenChange={o => !o && s.act('ravi-cancel')}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Ask MLOps to confirm</DialogTitle>
          <DialogDescription>Drafted by Tera. Nothing is sent until you press Send.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-[14px]">
          <div className="flex gap-2 text-muted-foreground"><span className="w-10">To</span><span className="text-foreground">Ravi Menon · #mlops-oncall</span></div>
          <div className="rounded-md border bg-muted px-3.5 py-3 leading-relaxed text-ink2">
            Hi Ravi, I’m looking into a precision drop on <b className="text-foreground">fraud-score-v4.2</b> that started Sat 02:10. Did the 01:45 server upgrade change anything in the scoring service’s settings, environment or libraries, apart from the numpy patch?
            <div className="mt-2 text-[13px] text-primary">↳ Read-only link to INC-2041</div>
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




