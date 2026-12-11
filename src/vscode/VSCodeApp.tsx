import { Fragment, forwardRef, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle, ArrowLeftRight, Bell, Blocks, Check, ChevronDown, ChevronRight, CircleUser, Code2, Database, FileCode2,
  FileText, Files, Gauge, GitBranch, GitCommitHorizontal, Layers, Loader2, Lock, MessageSquare, Minus, PanelBottom, RotateCcw, Search, Settings, ShieldCheck, Square, X,
} from 'lucide-react'
import { useScenario, stageLabel, clockDate, SAVE_KEY, type Scenario } from '../engine'
import { OTHER_INCIDENTS, SOURCES, SOURCE_ORDER, VARIANTS, fmt } from '../data'
import { InvestigationView, NextAction, RaviDraft, viewTabs } from '../App'
import { DecisionRoom, ApprovalSheet } from '../components/Decision'
import { Execution, Resolution } from '../components/Outcome'
import { AgentPanel } from '../components/AgentPanel'
import { Spotlight } from '../components/Spotlight'
import { AgentMark, cx } from '../ui'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ProductTour, type TourStep } from '../components/ProductTour'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

// A short guide for whoever opens this approach: the shared parts first, then what only the editor can do.
const TOUR_VSC: TourStep[] = [
  { page: 'app', target: 'impact', delay: 900, at: [0.62, 0.86],
    text: 'The email opened VS Code on Maya’s repo, with the incident in a tab. How bad it is: precision fell from 91.1% to 83.0%.' },
  { page: 'app', target: 'vsc-tera', at: [0.6, 0.3],
    text: 'My view in the side bar: the open incident, every source I read, and the causes as I rank them.' },
  { page: 'app', target: 'recommend', at: [0.34, 0.8],
    text: 'My recommended fix, how sure I am, and the result I expect. Nothing changes in production until you approve it.' },
  { page: 'app', target: 'sec-reason', at: [0.3, 0.62],
    text: 'Every possible cause, ranked by the evidence. If you disagree, say so and I’ll check again.' },
  { page: 'app', target: 'vsc-evidence', at: [0.6, 0.5],
    text: 'Only here: the evidence sits on Maya’s own code. Open config.yaml to see the line that caused the drop.' },
  { page: 'app', target: 'scenarios', at: [0.5, 0.6],
    text: 'Demo scenarios: try low confidence, conflicting evidence, no access, a wrong diagnosis or a planned change. Switch approaches, just below, opens the console version.' },
  { page: 'app', target: 'vsc-home', at: [0.6, 0.6],
    text: 'This is where I live. Click me for the incident and the evidence, or use Ask Tera to chat with me.' },
]
import { CONFIG_REVERTED, CONFIG_V38, FILES, TREE, type FileId, type Lang } from './files'

// Approach 2: Tera as an extension in Maya's editor.
// Same engine as the console; the investigation opens as an editor tab, Tera chats in the side bar,
// and its findings are pinned to the lines of code they're about.
type TabId = FileId | 'incident' | 'diff'
type SideView = 'explorer' | 'tera' | 'search' | 'scm' | 'extensions'
type PanelTab = 'problems' | 'output' | 'terminal'
const UI_KEY = 'mm-vscode'
const MONO = { fontFamily: 'Consolas, "JetBrains Mono", "Courier New", monospace' }
const TERA_BLUE = '#3458F4'

export function VSCodeApp({ onExit, onRestart }: { onExit: () => void; onRestart: () => void }) {
  const s = useScenario()
  const [saved] = useState(() => { try { return JSON.parse(sessionStorage.getItem(UI_KEY) ?? 'null') as { tabs: TabId[]; active: TabId; side: SideView | null; panel: PanelTab; committed?: boolean } | null } catch { return null } })
  // She arrives from the alert email: her repo, the file she was in, and the incident open beside it.
  const [tabs, setTabs] = useState<TabId[]>(saved?.tabs ?? ['train', 'incident'])
  const [active, setActive] = useState<TabId>(saved?.active ?? 'incident')
  const [side, setSide] = useState<SideView | null>(saved?.side === undefined ? 'tera' : saved.side)
  const [panel, setPanel] = useState<PanelTab>(saved?.panel ?? 'terminal')
  const [panelOpen, setPanelOpen] = useState(false) // the incident gets the room; the terminal opens when a fix runs
  const [tour, setTour] = useState<number | null>(saved ? null : 0)
  const [palette, setPalette] = useState(false)
  const [committed, setCommitted] = useState(saved?.committed ?? false) // Maya commits Tera's rollback so the repo matches production
  useEffect(() => { if (saved) s.resume() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { sessionStorage.setItem(UI_KEY, JSON.stringify({ tabs, active, side, panel, committed })) }, [tabs, active, side, panel, committed])

  // The editor goes dark, VS Code style, for as long as this approach is open.
  useEffect(() => {
    const el = document.documentElement
    el.classList.add('dark', 'vsc')
    document.title = 'train.py · fraud-model · Visual Studio Code'
    return () => el.classList.remove('dark', 'vsc')
  }, [])
  // The usual VS Code shortcuts.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPalette(false)
      if (!(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      const views: Record<string, SideView> = { e: 'explorer', f: 'search', g: 'scm', x: 'extensions' }
      if (k === 'p') { e.preventDefault(); setPalette(p => !p) }
      else if (e.shiftKey && views[k]) { e.preventDefault(); setSide(views[k]) }
      else if (k === 'b') { e.preventDefault(); setSide(v => (v ? null : 'explorer')) }
      else if (k === '`') { e.preventDefault(); setPanel('terminal'); setPanelOpen(o => !o) }
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [])

  const open = (t: TabId) => { setTabs(ts => (ts.includes(t) ? ts : [...ts, t])); setActive(t) }
  const close = (t: TabId) => {
    setTabs(ts => { const next = ts.filter(x => x !== t); if (active === t) setActive(next[next.length - 1] ?? 'train'); return next.length ? next : [] })
  }
  const openIncident = () => open('incident')

  // Anything Tera points at (a walkthrough, a fix, an approval) brings the incident tab forward.
  const sig = `${s.spot?.n ?? ''}|${s.view}|${s.approvalOpen}`
  const lastSig = useRef(sig)
  useEffect(() => { if (sig !== lastSig.current) { lastSig.current = sig; if (s.spot || s.approvalOpen || s.view !== 'investigation') openIncident() } }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps
  // On a laptop screen, opening the chat folds the side bar away so the incident keeps its room.
  useEffect(() => { if (s.panelOpen && window.innerWidth < 1280) setSide(null) }, [s.panelOpen])
  // Executing a fix runs in a terminal she can watch.
  useEffect(() => { if (s.stage === 'executing') { setPanel('terminal'); setPanelOpen(true) } }, [s.stage])

  const reverted = s.approved.some(a => a.option.id === 'revert') && ['monitoring', 'resolved', 'reopened'].includes(s.stage)
  const dirty = reverted && !committed // the rollback is in her working tree until she commits it
  const problems = s.stage === 'resolved' ? 0 : 1
  const showPanel = (t: PanelTab) => { setPanel(t); setPanelOpen(true) }
  const startGuide = () => { open('incident'); setSide('tera'); s.setPanelOpen(false); setTour(0) }
  // The menu bar: what a person would reach for here. Greyed items are there so the menus read like VS Code's.
  const menus: Record<string, MenuItem[]> = {
    File: [{ label: 'Quick Open…', keys: 'Ctrl+P', run: () => setPalette(true) }, 'sep', { label: 'Save', keys: 'Ctrl+S' }, 'sep',
      { label: 'Close Editor', keys: 'Ctrl+F4', run: tabs.length ? () => close(active) : undefined }, { label: 'Close All Editors', run: tabs.length ? () => setTabs([]) : undefined }],
    Edit: [{ label: 'Undo', keys: 'Ctrl+Z' }, { label: 'Redo', keys: 'Ctrl+Y' }, 'sep', { label: 'Find in Files', keys: 'Ctrl+Shift+F', run: () => setSide('search') }],
    Selection: [{ label: 'Select All', keys: 'Ctrl+A' }, { label: 'Expand Selection', keys: 'Shift+Alt+→' }],
    View: [{ label: 'Command Palette…', keys: 'Ctrl+Shift+P', run: () => setPalette(true) }, 'sep',
      { label: 'Explorer', keys: 'Ctrl+Shift+E', run: () => setSide('explorer') }, { label: 'Search', keys: 'Ctrl+Shift+F', run: () => setSide('search') },
      { label: 'Source Control', keys: 'Ctrl+Shift+G', run: () => setSide('scm') }, { label: 'Extensions', keys: 'Ctrl+Shift+X', run: () => setSide('extensions') },
      { label: 'Tera', run: () => setSide('tera') }, 'sep',
      { label: 'Problems', keys: 'Ctrl+Shift+M', run: () => showPanel('problems') }, { label: 'Output', run: () => showPanel('output') }, { label: 'Terminal', keys: 'Ctrl+`', run: () => showPanel('terminal') }, 'sep',
      { label: 'Tera Chat', run: () => s.setPanelOpen(!s.panelOpen) }],
    Go: [{ label: 'Go to File…', keys: 'Ctrl+P', run: () => setPalette(true) }, { label: 'Go to Problem', keys: 'F8', run: () => showPanel('problems') }, 'sep', { label: 'Go to Incident INC-2041', run: openIncident }],
    Run: [{ label: 'Start Debugging', keys: 'F5' }, { label: 'Run Python File in Terminal', run: () => showPanel('terminal') }],
    Terminal: [{ label: 'New Terminal', keys: 'Ctrl+Shift+`', run: () => showPanel('terminal') }, { label: 'Run Task…' }],
    Help: [{ label: 'Show Tera’s guide', run: startGuide }, { label: 'Keyboard Shortcuts', keys: 'Ctrl+K Ctrl+S' }, 'sep', { label: 'Switch approaches', run: () => switchApproach() }],
  }
  // Restart replays this approach from Maya's inbox; Switch approaches goes back to the chooser.
  const clear = () => { sessionStorage.removeItem(SAVE_KEY); sessionStorage.removeItem(UI_KEY) }
  const restart = () => { clear(); onRestart() }
  const switchApproach = () => { clear(); onExit() }
  const title = active === 'incident' ? 'INC-2041 · Tera' : active === 'diff' ? 'config.yaml (v3.8 ↔ v3.9)' : FILES[active].name
  useEffect(() => { document.title = `${title} · fraud-model · Visual Studio Code` }, [title])

  return (
    <TooltipProvider delayDuration={300}>
    <div className="vsc-root flex h-svh flex-col overflow-hidden bg-[#1f1f1f] text-[13px] text-[#cccccc]" style={{ fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif' }}>
      <TitleBar s={s} menus={menus} onPalette={() => setPalette(true)} onChat={() => s.setPanelOpen(!s.panelOpen)} chatOn={s.panelOpen} />
      <div className="flex min-h-0 flex-1">
        <ActivityBar side={side} onSide={v => setSide(cur => (cur === v ? null : v))} unread={s.unread} busy={!!s.busy} scm={dirty ? 1 : 0}
          onPalette={() => setPalette(true)} onRestart={restart} demo={<ScenarioMenu s={s} onIncident={openIncident} onRestart={restart} />} onSwitch={switchApproach} />
        {side && (
          <div className="flex w-[268px] shrink-0 flex-col border-r border-[#2b2b2b] bg-[#181818]">
            {side === 'explorer' && <Explorer active={active} onOpen={open} reverted={dirty} />}
            {side === 'tera' && <TeraView s={s} onIncident={openIncident} onOpen={open} />}
            {side === 'extensions' && <ExtensionView />}
            {side === 'search' && <SearchView onOpen={open} />}
            {side === 'scm' && <ScmView dirty={dirty} committed={committed} onCommit={() => setCommitted(true)} onDiff={() => open('diff')} />}
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <TabStrip tabs={tabs} active={active} onPick={setActive} onClose={close} reverted={dirty} />
          <Breadcrumbs tab={active} />
          <div className="relative min-h-0 flex-1 overflow-hidden">
            {active === 'incident' ? <IncidentView s={s} />
              : active === 'diff' ? <DiffView reverted={reverted} />
              : tabs.includes(active) ? <CodeView id={active} s={s} reverted={reverted} onIncident={openIncident} onOpen={open} />
              : <Welcome onPalette={() => setPalette(true)} />}
            {!tabs.length && <Welcome onPalette={() => setPalette(true)} />}
          </div>
          {panelOpen && <BottomPanel s={s} tab={panel} onTab={setPanel} onClose={() => setPanelOpen(false)} onIncident={openIncident} />}
        </div>
        <AnimatePresence initial={false}>
          {s.panelOpen && (
            <motion.div initial={{ width: 0 }} animate={{ width: 380 }} exit={{ width: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 36 }}
              className="h-full shrink-0 overflow-hidden border-l border-[#2b2b2b]">
              <div className="h-full w-[380px]"><AgentPanel s={s} tz="IST" /></div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <StatusBar s={s} problems={problems} onTera={() => s.setPanelOpen(!s.panelOpen)} onProblems={() => { setPanel('problems'); setPanelOpen(true) }} onPanel={() => setPanelOpen(o => !o)} />

      {tour === null && <Toasts s={s} onOpenIncident={openIncident} />}
      {palette && <Palette s={s} onClose={() => setPalette(false)} onIncident={openIncident} onRestart={restart} onOpen={open} onGuide={startGuide} />}
      <Spotlight s={s} />
      <ApprovalSheet s={s} />
      <RaviDraft s={s} />
      <ProductTour steps={TOUR_VSC} step={tour} page="app" onStep={setTour} onEnd={() => setTour(null)} home="vsc-home" homeArc={false} />
    </div>
    </TooltipProvider>
  )
}

// ------------------------------------------------------------------ title bar and activity bar
function TitleBar({ menus, onPalette, onChat, chatOn }: { s: Scenario; menus: Record<string, MenuItem[]>; onPalette: () => void; onChat: () => void; chatOn: boolean }) {
  const [menu, setMenu] = useState<string | null>(null)
  return (
    <div className="flex h-[35px] shrink-0 items-center border-b border-[#2b2b2b] bg-[#181818] px-2 text-[13px]">
      <Code2 className="mr-2 size-4 text-[#3794ff]" aria-hidden />
      <nav className="hidden items-center lg:flex" aria-label="Menu">
        {Object.keys(menus).map(m => (
          <div key={m} className="relative">
            <button onClick={() => setMenu(cur => (cur === m ? null : m))} onMouseEnter={() => menu && setMenu(m)} aria-expanded={menu === m}
              className={cx('rounded px-2 py-0.5 text-[#cccccc] hover:bg-[#2a2d2e]', menu === m && 'bg-[#2a2d2e]')}>{m}</button>
            {menu === m && <MenuList items={menus[m]} onClose={() => setMenu(null)} className="top-[26px] left-0" />}
          </div>
        ))}
      </nav>
      <div className="flex flex-1 justify-center">
        <button data-tour="vsc-palette" onClick={onPalette} className="flex h-[24px] w-full max-w-[520px] items-center justify-center gap-2 rounded-md border border-[#3c3c3c] bg-[#252526] text-[#9d9d9d] hover:border-[#4b4b4b]" title="Command palette (Ctrl+Shift+P)">
          <Search className="size-3.5" /> fraud-model
        </button>
      </div>
      <div className="flex items-center gap-1">
        <button onClick={onChat} aria-pressed={chatOn} className={cx('grid size-7 place-items-center rounded hover:bg-[#2a2d2e]', chatOn && 'bg-[#2a2d2e]')} title="Toggle Tera chat"><MessageSquare className="size-4" /></button>
        <span className="mx-1 hidden h-4 w-px bg-[#3c3c3c] md:block" />
        <span className="hidden items-center md:flex" aria-hidden><Minus className="mx-2.5 size-4" /><Square className="mx-2.5 size-3.5" /><X className="mx-2.5 size-4" /></span>
      </div>
    </div>
  )
}

function ActivityBar({ side, onSide, unread, busy, scm, onPalette, onRestart, demo, onSwitch }: { side: SideView | null; onSide: (v: SideView) => void; unread: number; busy: boolean; scm: number; onPalette: () => void; onRestart: () => void; demo: ReactNode; onSwitch: () => void }) {
  const [menu, setMenu] = useState<'account' | 'settings' | null>(null)
  const item = (v: SideView, label: string, icon: ReactNode, badge?: number) => (
    <button key={v} onClick={() => onSide(v)} aria-pressed={side === v} title={label} data-tour={v === 'tera' ? 'vsc-home' : undefined}
      className={cx('relative grid h-12 w-12 place-items-center text-[#858585] hover:text-white', side === v && 'text-white')}>
      {side === v && <span className="absolute inset-y-0 left-0 w-[2px] bg-white" />}
      {icon}
      {!!badge && <span className="absolute right-2 bottom-2 grid h-4 min-w-4 place-items-center rounded-full bg-[#0078d4] px-1 text-[10px] font-semibold text-white">{badge}</span>}
    </button>
  )
  return (
    <div className="flex w-12 shrink-0 flex-col justify-between bg-[#181818]">
      <div>
        {item('explorer', 'Explorer', <Files className="size-6" strokeWidth={1.5} />)}
        {item('search', 'Search', <Search className="size-6" strokeWidth={1.5} />)}
        {item('scm', 'Source Control', <GitBranch className="size-6" strokeWidth={1.5} />, scm)}
        {item('extensions', 'Extensions', <Blocks className="size-6" strokeWidth={1.5} />)}
        {item('tera', 'Tera', <span className={cx('grid size-7 place-items-center rounded-md', side === 'tera' ? 'text-white' : 'text-[#c5c5c5]')}><AgentMark size={22} active={busy} live /></span>, unread)}
      </div>
      <div>
        {/* The prototype's own controls sit above the editor's, set apart by a rule. */}
        {demo}
        <RailButton label="Switch approaches" onClick={onSwitch}><ArrowLeftRight className="size-[22px]" strokeWidth={1.5} /></RailButton>
        <div className="mx-3 my-1 h-px bg-[#2b2b2b]" />
        <div className="relative">
          <button onClick={() => setMenu(m => (m === 'account' ? null : 'account'))} title="Accounts" className="grid h-12 w-12 place-items-center text-[#858585] hover:text-white"><CircleUser className="size-6" strokeWidth={1.5} /></button>
          {menu === 'account' && <MenuList onClose={() => setMenu(null)} className="bottom-2 left-12" items={[
            { label: 'Maya Rao · Teradata SSO' }, { label: 'vantage-prod · read-only role' }, 'sep', { label: 'Sign Out' }]} />}
        </div>
        <div className="relative">
          <button onClick={() => setMenu(m => (m === 'settings' ? null : 'settings'))} title="Manage" className="grid h-12 w-12 place-items-center text-[#858585] hover:text-white"><Settings className="size-6" strokeWidth={1.5} /></button>
          {menu === 'settings' && <MenuList onClose={() => setMenu(null)} className="bottom-2 left-12" items={[
            { label: 'Command Palette…', keys: 'Ctrl+Shift+P', run: onPalette }, { label: 'Extensions', keys: 'Ctrl+Shift+X', run: () => onSide('extensions') },
            { label: 'Settings', keys: 'Ctrl+,' }, { label: 'Themes' }, 'sep', { label: 'Restart prototype', run: onRestart }]} />}
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ side bar views
function ViewTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="flex h-[35px] shrink-0 items-center justify-between px-5 text-[11px] font-normal tracking-wide text-[#bbbbbb]">{children}{right}</div>
}
function Group({ title, children, open: o = true, right }: { title: string; children: ReactNode; open?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(o)
  return (
    <div className="border-t border-[#2b2b2b] first:border-t-0">
      <button onClick={() => setOpen(!open)} className="flex h-[22px] w-full items-center gap-0.5 px-1 text-[11px] font-bold tracking-wide text-[#cccccc] uppercase hover:bg-[#2a2d2e]">
        {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}<span className="flex-1 text-left">{title}</span>{right}
      </button>
      {open && <div className="pb-1">{children}</div>}
    </div>
  )
}
function Row({ depth = 0, icon, label, hint, active, onClick, tone }: { depth?: number; icon?: ReactNode; label: ReactNode; hint?: ReactNode; active?: boolean; onClick?: () => void; tone?: string }) {
  return (
    <button onClick={onClick} className={cx('flex h-[22px] w-full items-center gap-1.5 pr-3 text-left text-[13px] hover:bg-[#2a2d2e]', active && 'bg-[#37373d] text-white')} style={{ paddingLeft: 8 + depth * 12 }}>
      <span className="grid w-4 shrink-0 place-items-center">{icon}</span>
      <span className={cx('min-w-0 flex-1 truncate', tone)}>{label}</span>
      {hint && <span className="shrink-0 text-[12px] text-[#9d9d9d]">{hint}</span>}
    </button>
  )
}
const fileIcon = (lang: Lang) => lang === 'py' ? <FileCode2 className="size-3.5 text-[#e8c34e]" /> : lang === 'yaml' ? <FileText className="size-3.5 text-[#cb5a5a]" /> : lang === 'sql' ? <Database className="size-3.5 text-[#e37933]" /> : <FileText className="size-3.5 text-[#519aba]" />

function Explorer({ active, onOpen, reverted }: { active: TabId; onOpen: (t: TabId) => void; reverted: boolean }) {
  const [shut, setShut] = useState<string[]>([])
  const fold = (d: string) => setShut(x => (x.includes(d) ? x.filter(y => y !== d) : [...x, d]))
  return (
    <>
      <ViewTitle>EXPLORER</ViewTitle>
      <Group title="fraud-model">
        {TREE.map(d => (
          <Fragment key={d.dir}>
            {d.dir && <Row depth={0} icon={shut.includes(d.dir) ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />} label={d.dir} onClick={() => fold(d.dir)} hint={d.tera ? <span className="text-[#8FA6FF]">Tera</span> : undefined} />}
            {!shut.includes(d.dir) && d.files.map(f => <Row key={f} depth={d.dir ? 1 : 0} icon={fileIcon(FILES[f].lang)} label={FILES[f].name} active={active === f} onClick={() => onOpen(f)}
              tone={f === 'config' && reverted ? 'text-[#e2c08d]' : undefined} hint={f === 'config' && reverted ? <span className="text-[#e2c08d]">M</span> : undefined} />)}
          </Fragment>
        ))}
      </Group>
      <Group title="Outline" open={false}><p className="px-6 py-1 text-[12px] text-[#9d9d9d]">No symbols.</p></Group>
    </>
  )
}

function TeraView({ s, onIncident, onOpen }: { s: Scenario; onIncident: () => void; onOpen: (t: TabId) => void }) {
  const sorted = [...s.causes].sort((a, b) => b.confidence - a.confidence)
  const icon = (st: string) => st === 'done' ? <Check className="size-3.5 text-[#89d185]" /> : st === 'running' ? <Loader2 className="size-3.5 animate-spin text-[#3794ff]" /> : st === 'timeout' ? <AlertTriangle className="size-3.5 text-[#cca700]" /> : st === 'denied' ? <Lock className="size-3.5 text-[#cca700]" /> : <span className="size-1.5 rounded-full bg-[#6b6b6b]" />
  const focus = (id: string) => {
    onIncident()
    if (id === 'pipeline' || id === 'infra' || id === 'threshold') s.act('show', `cause-${id}`)
    else s.setFocusCause(id as never)
  }
  return (
    <>
      <ViewTitle right={<span className="flex items-center gap-1 text-[#8FA6FF]"><ShieldCheck className="size-3.5" />read-only</span>}>TERA: INCIDENTS</ViewTitle>
      <div data-tour="vsc-tera" className="min-h-0 flex-1 overflow-y-auto">
        <Group title="Open">
          <IncidentCard s={s} onIncident={onIncident} />
        </Group>
        <Group title="Where Tera looked" right={<span className="pr-2 font-normal normal-case text-[#9d9d9d]">{SOURCE_ORDER.filter(id => s.sources[id] === 'done').length}/5</span>}>
          {SOURCE_ORDER.map(id => <Row key={id} depth={1} icon={icon(s.sources[id])} label={SOURCES[id].name} hint={s.sources[id] === 'timeout' ? 'timed out' : s.sources[id] === 'denied' ? 'no access' : undefined} onClick={() => { onIncident(); s.act('show', 'coverage') }} />)}
          <Row depth={1} icon={<span className="size-1.5 rounded-full border border-[#6b6b6b]" />} label="Business calendar" hint={s.flags.context ? 'from you' : 'not connected'} />
        </Group>
        <Group title="Possible causes">
          {!s.revealed ? <p className="flex items-center gap-1.5 px-6 py-1 text-[12px] text-[#9d9d9d]"><Loader2 className="size-3 animate-spin" />Ranking causes…</p>
            : sorted.map(c => (
              <button key={c.id} onClick={() => focus(c.id)} className="flex w-full items-center gap-2 py-[3px] pr-3 pl-6 text-left hover:bg-[#2a2d2e]">
                <span className="min-w-0 flex-1 truncate">{c.title}</span>
                <span className="h-1 w-10 shrink-0 overflow-hidden rounded-full bg-[#3c3c3c]"><span className="block h-full rounded-full" style={{ width: `${c.confidence}%`, background: TERA_BLUE }} /></span>
                <span className="w-8 shrink-0 text-right text-[12px] tabular-nums text-[#9d9d9d]">{c.confidence}%</span>
              </button>
            ))}
        </Group>
        <div data-tour="vsc-evidence"><Group title="Evidence in your repo">
          <Row depth={1} icon={fileIcon('yaml')} label="config.yaml" hint="line 6" onClick={() => onOpen('config')} />
          <Row depth={1} icon={fileIcon('py')} label="train.py" hint="line 7" onClick={() => onOpen('train')} />
          <Row depth={1} icon={fileIcon('sql')} label="pipeline_deploy.sql" hint="Tera" onClick={() => onOpen('qDeploy')} />
          <Row depth={1} icon={fileIcon('sql')} label="feature_drift.sql" hint="Tera" onClick={() => onOpen('qDrift')} />
        </Group></div>
        <Group title="Resolved" open={false}>
          {OTHER_INCIDENTS.slice(0, 3).map(i => <Row key={i.id} depth={1} icon={<span className="size-2 rounded-full bg-[#89d185]" />} label={`${i.code} · ${i.title}`} />)}
        </Group>
      </div>
      <div className="border-t border-[#2b2b2b] p-3">
        <button data-tour="ask-tera" onClick={() => s.setPanelOpen(true)} className="flex h-[26px] w-full items-center justify-center gap-2 rounded-sm bg-[#0078d4] text-[13px] text-white hover:bg-[#026ec1]"><AgentMark size={14} className="text-white" />Ask Tera</button>
      </div>
    </>
  )
}

function ExtensionView() {
  return (
    <>
      <ViewTitle>EXTENSIONS: INSTALLED</ViewTitle>
      <div className="mx-2 flex gap-3 rounded bg-[#37373d] p-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-[#0b1240] text-white"><AgentMark size={24} className="text-white" /></span>
        <div className="min-w-0 text-[12.5px] leading-snug">
          <div className="font-semibold text-white">Tera for Teradata</div>
          <div className="text-[#9d9d9d]">Investigates model incidents inside Teradata, next to your code.</div>
          <div className="mt-1 text-[#9d9d9d]">Teradata · v0.4.0</div>
        </div>
      </div>
      <div className="space-y-2 px-4 pt-4 text-[12.5px] leading-snug text-[#cccccc]">
        <p className="text-[11px] font-bold tracking-wide text-[#bbbbbb]">PERMISSIONS</p>
        <p className="flex gap-2"><ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-[#89d185]" />Reads Teradata through the MCP server, with your access. Queries run in place; only summaries come back.</p>
        <p className="flex gap-2"><Lock className="mt-0.5 size-3.5 shrink-0 text-[#cca700]" />Can’t change anything in production without your approval in the incident tab.</p>
        <p className="flex gap-2"><FileText className="mt-0.5 size-3.5 shrink-0 text-[#9d9d9d]" />Every query and decision goes to the team’s audit log.</p>
      </div>
    </>
  )
}

// ------------------------------------------------------------------ editor
function TabStrip({ tabs, active, onPick, onClose, reverted }: { tabs: TabId[]; active: TabId; onPick: (t: TabId) => void; onClose: (t: TabId) => void; reverted: boolean }) {
  const meta = (t: TabId) => t === 'incident' ? { icon: <AgentMark size={14} className="text-[#8FA6FF]" />, label: 'INC-2041 · Tera' }
    : t === 'diff' ? { icon: <ArrowLeftRight className="size-3.5 text-[#cb5a5a]" />, label: 'config.yaml (v3.8 ↔ v3.9)' }
    : { icon: fileIcon(FILES[t].lang), label: FILES[t].name }
  return (
    <div className="flex h-[35px] shrink-0 overflow-x-auto bg-[#181818]" role="tablist">
      {tabs.map(t => {
        const m = meta(t)
        return (
          <div key={t} role="tab" aria-selected={active === t} onClick={() => onPick(t)}
            className={cx('group relative flex h-full shrink-0 cursor-pointer items-center gap-1.5 border-r border-[#2b2b2b] pr-2 pl-3', active === t ? 'bg-[#1f1f1f] text-white' : 'text-[#9d9d9d] hover:bg-[#1f1f1f]/60')}>
            {active === t && <span className="absolute inset-x-0 top-0 h-px bg-[#0078d4]" />}
            {m.icon}<span className={cx(t === 'config' && reverted && 'text-[#e2c08d]', (t === 'qDeploy' || t === 'qDrift') && 'italic')}>{m.label}</span>
            <button onClick={e => { e.stopPropagation(); onClose(t) }} aria-label={`Close ${m.label}`} className={cx('ml-1 grid size-5 place-items-center rounded hover:bg-[#3c3c3c]', active === t ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}><X className="size-3.5" /></button>
          </div>
        )
      })}
      <div className="flex-1 border-b border-[#2b2b2b]" />
    </div>
  )
}
function Breadcrumbs({ tab }: { tab: TabId }) {
  const parts = tab === 'incident' ? ['Tera', 'Incidents', 'INC-2041'] : tab === 'diff' ? ['pipelines', 'merchant_features_daily', 'config.yaml'] : FILES[tab].path.split('/')
  return <div className="flex h-[22px] shrink-0 items-center gap-1 bg-[#1f1f1f] px-4 text-[12px] text-[#a9a9a9]">{parts.map((p, i) => <Fragment key={i}>{i > 0 && <ChevronRight className="size-3" />}<span>{p}</span></Fragment>)}</div>
}

type Lens = { match: string; text: string; links: { label: string; go: () => void }[]; squiggle?: boolean }
function CodeView({ id, s, reverted, onIncident, onOpen }: { id: FileId; s: Scenario; reverted: boolean; onIncident: () => void; onOpen: (t: TabId) => void }) {
  const f = FILES[id]
  const text = id === 'config' && reverted ? CONFIG_REVERTED : f.text
  const lines = text.split('\n')
  const intended = s.variant === 'intended'
  const lenses: Lens[] = []
  if (s.revealed && id === 'config' && !reverted) lenses.push({ match: 'version: v3.9', squiggle: !intended,
    text: intended ? 'Tera · INC-2041: planned migration CHG-3318, approved by Fraud Ops until v4.3 ships' : 'Tera · INC-2041: this update left 14,203 merchant codes unmapped, so 31% of transactions have no merchant category',
    links: [{ label: 'Open investigation', go: onIncident }, { label: 'Compare with v3.8', go: () => onOpen('diff') }, { label: 'Show query', go: () => onOpen('qDeploy') }] })
  if (id === 'config' && reverted) lenses.push({ match: 'version: v3.8', text: 'Tera · applied after your approval · undo: re-apply v3.9 (one step, about 4 min)', links: [{ label: 'Open outcome', go: onIncident }] })
  if (s.revealed && id === 'train') lenses.push({ match: '"merchant_category"', squiggle: !intended && !reverted,
    text: reverted ? 'Tera · merchant_category is healthy again (0.5% missing)' : 'Tera · INC-2041: merchant_category is missing for 31% of production traffic since Sat 02:10. Training on it now will learn the gap.',
    links: [{ label: 'Open investigation', go: onIncident }, { label: 'Show drift query', go: () => onOpen('qDrift') }] })
  if (id === 'serving' && s.flags.reopened) lenses.push({ match: 'threshold: 0.72', squiggle: true, text: 'Tera · the deployed service overrides this to 0.68 (settings rev 214). The registry doesn’t track that setting.', links: [{ label: 'Open investigation', go: onIncident }] })
  const lensAt = (l: string) => lenses.find(x => l.includes(x.match))
  return (
    <div className="absolute inset-0 overflow-auto bg-[#1f1f1f] pt-1 pb-24" style={MONO}>
      {f.readOnly && <div className="mx-4 mb-2 flex items-center gap-2 rounded border border-[#3458F4]/40 bg-[#3458F4]/10 px-3 py-1.5 text-[12px] text-[#c9d3ff]" style={{ fontFamily: 'inherit' }}><AgentMark size={14} className="text-[#8FA6FF]" />Read-only. Tera wrote and ran this query inside Teradata for INC-2041; it returned a summary only.</div>}
      {lines.map((l, i) => {
        const lens = lensAt(l)
        return (
          <Fragment key={i}>
            {lens && (
              <div className="flex" style={{ fontFamily: '"Segoe UI", system-ui, sans-serif' }}>
                <span className="w-14 shrink-0" />
                <span className="flex flex-wrap items-center gap-x-1.5 py-0.5 pl-4 text-[12px] text-[#9d9d9d]">
                  <AgentMark size={12} className="text-[#8FA6FF]" /><span className="text-[#b7c3ff]">{lens.text}</span>
                  {lens.links.map(k => <Fragment key={k.label}><span>|</span><button onClick={k.go} className="hover:text-[#3794ff] hover:underline">{k.label}</button></Fragment>)}
                </span>
              </div>
            )}
            <div className={cx('flex text-[14px] leading-[20px]', lens && 'bg-[#3458F4]/10')}>
              <span className="w-14 shrink-0 pr-4 text-right text-[#6e7681] select-none">{i + 1}</span>
              <span className="pr-8 whitespace-pre" style={lens?.squiggle ? { textDecoration: 'underline wavy #cca700', textUnderlineOffset: 3 } : undefined}>{highlight(l, f.lang)}</span>
            </div>
          </Fragment>
        )
      })}
    </div>
  )
}

function DiffView({ reverted }: { reverted: boolean }) {
  const a = CONFIG_V38.split('\n'), b = FILES.config.text.split('\n')
  const side = (lines: string[], other: string[], kind: 'del' | 'add') => (
    <div className="min-w-0 flex-1 overflow-x-auto">
      {lines.map((l, i) => {
        const changed = l !== other[i]
        return <div key={i} className={cx('flex text-[14px] leading-[20px]', changed && (kind === 'del' ? 'bg-[#f14c4c]/15' : 'bg-[#2ea043]/20'))}>
          <span className="w-10 shrink-0 pr-3 text-right text-[#6e7681] select-none">{i + 1}</span>
          <span className="whitespace-pre">{highlight(l, 'yaml')}</span>
        </div>
      })}
    </div>
  )
  return (
    <div className="absolute inset-0 overflow-auto bg-[#1f1f1f]" style={MONO}>
      <div className="flex border-b border-[#2b2b2b] text-[12px] text-[#9d9d9d]" style={{ fontFamily: '"Segoe UI", system-ui, sans-serif' }}>
        <span className="flex-1 px-4 py-1">{reverted ? 'v3.8 · back in production (your rollback)' : 'v3.8 · before Sat 02:00'}</span><span className="flex-1 border-l border-[#2b2b2b] px-4 py-1">{reverted ? 'v3.9 · rolled back' : 'v3.9 · in production now'}</span>
      </div>
      <div className="flex divide-x divide-[#2b2b2b] pt-1">{side(a, b, 'del')}{side(b, a, 'add')}</div>
      <p className="mx-4 mt-4 flex items-start gap-2 rounded border border-[#3458F4]/40 bg-[#3458F4]/10 px-3 py-2 text-[12.5px] leading-snug text-[#c9d3ff]" style={{ fontFamily: '"Segoe UI", system-ui, sans-serif' }}>
        <AgentMark size={14} className="mt-0.5 shrink-0 text-[#8FA6FF]" /><span>Two lines changed. The new taxonomy (mcc-v5) doesn’t know 14,203 of the codes in live traffic, and <code style={MONO}>on_unknown_category: set_null</code> turns each of them into a missing category.</span>
      </p>
    </div>
  )
}

// Small VS Code Dark+ style highlighting.
function highlight(line: string, lang: Lang): ReactNode {
  if (lang === 'md') return <span className={line.startsWith('#') ? 'font-bold text-[#569cd6]' : ''}>{line}</span>
  const cm = lang === 'sql' ? line.indexOf('--') : line.indexOf('#')
  const code = cm >= 0 ? line.slice(0, cm) : line
  const comment = cm >= 0 ? line.slice(cm) : ''
  let body: ReactNode = code
  if (lang === 'yaml') {
    const m = code.match(/^(\s*-?\s*)([\w.]+)(:)(.*)$/)
    if (m) body = <>{m[1]}<span className="text-[#9cdcfe]">{m[2]}</span>{m[3]}<span className={/^\s*[\d.]+\s*$/.test(m[4]) ? 'text-[#b5cea8]' : 'text-[#ce9178]'}>{m[4]}</span></>
  } else {
    const kw = lang === 'py' ? /^(from|import|def|return|with|as|if|lambda|for|in|not)$/ : /^(SELECT|FROM|WHERE|AND|BETWEEN|ORDER|BY|ON|AS|USING|TIMESTAMP|GROUP|COUNT|CASE|WHEN|THEN|ELSE|END|AVG|INTERVAL|HOUR)$/i
    body = code.split(/(\b\w+\b|"[^"]*"|'[^']*')/).map((t, i) =>
      kw.test(t) ? <span key={i} className={lang === 'py' ? 'text-[#c586c0]' : 'text-[#569cd6]'}>{t}</span>
        : /^["']/.test(t) ? <span key={i} className="text-[#ce9178]">{t}</span>
        : /^\d[\d.]*$/.test(t) ? <span key={i} className="text-[#b5cea8]">{t}</span>
        : /^(TD_\w+|create_context|DataFrame|HistGradientBoostingClassifier|load|train)$/.test(t) ? <span key={i} className="text-[#dcdcaa]">{t}</span>
        : t)
  }
  return <>{body}{comment && <span className="text-[#6a9955]">{comment}</span>}</>
}

function Welcome({ onPalette }: { onPalette: () => void }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-[#1f1f1f] text-[#9d9d9d]">
      <button onClick={onPalette} className="text-[13px] hover:text-white">Show all commands · Ctrl+Shift+P</button>
    </div>
  )
}

// The investigation itself, as an editor tab. It is the same view as the console, so the
// two approaches never disagree about the evidence.
function IncidentView({ s }: { s: Scenario }) {
  const tabs = viewTabs(s)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.scrollTo({ top: 0 }) }, [s.view])
  return (
    <div ref={ref} className="absolute inset-0 overflow-y-auto bg-background text-foreground" style={{ fontFamily: 'Inter, "Segoe UI", system-ui, sans-serif' }}>
      {/* Header and body share one centred column, so wide screens keep them aligned instead of stranding the status on the far right. */}
      <div className="border-b bg-background px-6 pt-4">
        <div className="mx-auto w-full max-w-[1320px]">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[20px] font-semibold tracking-tight">Fraud model precision dropped</h1>
          <span className={cx('rounded-full px-2 py-0.5 text-[12px] font-medium', s.stage === 'resolved' ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad')}>{s.stage === 'resolved' ? 'Resolved' : 'High impact'}</span>
          <span className="ml-auto flex items-center gap-3 text-[12.5px] text-muted-foreground">{s.busy && <Loader2 className="size-3.5 animate-spin" />}{s.busy ? `${s.busy}…` : stageLabel(s)}<NextAction s={s} size="sm" /></span>
        </div>
        <p className="mt-0.5 text-[13px] text-muted-foreground">fraud-score-v4.2 · INC-2041 · opened from your editor</p>
        <div className="mt-3 flex gap-5" role="tablist">
          {tabs.map(t => <button key={t.id} role="tab" disabled={!t.enabled} aria-selected={s.view === t.id} onClick={() => s.setView(t.id)}
            className={cx('border-b-2 pb-2 text-[14px] disabled:opacity-40', s.view === t.id ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>{t.label}</button>)}
        </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-[1372px] space-y-5 px-6 pt-5 pb-24" style={s.spot ? { paddingBottom: '60vh' } : undefined}>
        {s.view === 'investigation' && <InvestigationView s={s} tz="IST" />}
        {s.view === 'decision' && (s.stage === 'executing' || s.stage === 'monitoring' || s.stage === 'reopened' ? <Execution s={s} /> : <DecisionRoom s={s} />)}
        {s.view === 'resolution' && <Resolution s={s} tz="IST" />}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ bottom panel
function BottomPanel({ s, tab, onTab, onClose, onIncident }: { s: Scenario; tab: PanelTab; onTab: (t: PanelTab) => void; onClose: () => void; onIncident: () => void }) {
  const t = (id: PanelTab, label: string, n?: number) => (
    <button onClick={() => onTab(id)} className={cx('flex h-full items-center gap-1.5 border-b text-[11px] tracking-wide uppercase', tab === id ? 'border-[#e7e7e7] text-white' : 'border-transparent text-[#9d9d9d] hover:text-white')}>
      {label}{n !== undefined && n > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#616161] px-1 text-[10px] text-white">{n}</span>}
    </button>
  )
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }) }, [tab, s.audit.length, s.exec, s.recovery.length])
  const time = (m: number) => fmt(clockDate(m), 'IST', false)
  const executing = s.exec.length > 0
  return (
    <div className="flex h-[210px] shrink-0 flex-col border-t border-[#2b2b2b] bg-[#181818]">
      <div className="flex h-[35px] shrink-0 items-center gap-5 px-4">
        {t('problems', 'Problems', s.stage === 'resolved' ? 0 : 1)}{t('output', 'Output')}{t('terminal', 'Terminal')}
        <span className="flex-1" />
        {tab === 'output' && <span className="text-[12px] text-[#9d9d9d]">Tera</span>}
        {tab === 'terminal' && <span className="text-[12px] text-[#9d9d9d]">{executing ? 'Tera: apply fix' : 'bash'}</span>}
        <button onClick={onClose} aria-label="Close panel" className="grid size-6 place-items-center rounded hover:bg-[#2a2d2e]"><X className="size-4" /></button>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pb-2 text-[13px] leading-[19px]" style={tab === 'problems' ? undefined : MONO}>
        {tab === 'problems' && (s.stage === 'resolved'
          ? <p className="text-[#9d9d9d]">No problems have been detected in the workspace.</p>
          : <button onClick={onIncident} className="flex w-full items-start gap-2 rounded px-1 py-0.5 text-left hover:bg-[#2a2d2e]">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#cca700]" />
              <span>fraud-score-v4.2: precision 83.0% is below the 85% alert line (INC-2041) <span className="text-[#9d9d9d]">Tera · production</span></span>
            </button>)}
        {tab === 'output' && (s.audit.length ? s.audit.map(e => (
          <div key={e.id}><span className="text-[#6a9955]">[{time(e.at)}]</span> <span className={e.kind === 'write' ? 'text-[#e2c08d]' : e.kind === 'decision' ? 'text-[#c586c0]' : 'text-[#9cdcfe]'}>{e.actor.toLowerCase().padEnd(5)} {e.kind.padEnd(8)}</span> {e.text}</div>
        )) : <span className="text-[#9d9d9d]">Tera: waiting for an incident.</span>)}
        {tab === 'terminal' && (executing ? (
          <>
            <div><span className="text-[#89d185]">tera</span> apply --incident INC-2041 --approved-by maya</div>
            {s.exec.map((x, i) => <div key={i} className={x.state === 'pending' ? 'text-[#6e7681]' : ''}>{x.state === 'done' ? <span className="text-[#89d185]">✓</span> : x.state === 'running' ? <span className="text-[#3794ff]">›</span> : ' '} {x.label}{x.state === 'running' && '…'}</div>)}
            {s.recovery.length > 0 && <div className="text-[#9cdcfe]">watching precision: {s.recovery.map(p => p.toFixed(1)).join(' → ')}%</div>}
            {s.stage === 'resolved' && <div className="text-[#89d185]">✓ recovery confirmed. Report drafted in the incident tab.</div>}
            {s.stage === 'reopened' && <div className="text-[#f14c4c]">✗ precision stayed at 84.2% (expected 90.1%). Tera reopened the investigation.</div>}
          </>
        ) : (
          <>
            <div><span className="text-[#89d185]">(fraud) maya@ws-14</span>:<span className="text-[#3794ff]">~/fraud-model</span>$ python models/fraud_score_v4_2/train.py</div>
            <div>Connected to vantage-prod (read-only role)</div>
            <div>Loading fraud.features_scored, split=train … 2,400,118 rows</div>
            <div>epoch 1/8  auc 0.861</div><div>epoch 2/8  auc 0.866</div><div>epoch 3/8  auc 0.869</div>
            <div className="text-[#cca700]">warning: merchant_category has 31.2% nulls in the last 56 h (was 0.4%)</div>
            <div><span className="text-[#89d185]">(fraud) maya@ws-14</span>:<span className="text-[#3794ff]">~/fraud-model</span>$ <span className="inline-block h-[15px] w-[7px] translate-y-0.5 animate-pulse bg-[#cccccc]" /></div>
          </>
        ))}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ status bar
function StatusBar({ s, problems, onTera, onProblems, onPanel }: { s: Scenario; problems: number; onTera: () => void; onProblems: () => void; onPanel: () => void }) {
  return (
    <div className="flex h-[22px] shrink-0 items-center border-t border-[#2b2b2b] bg-[#181818] text-[12px] text-[#cccccc]">
      <span className="flex h-full items-center gap-1.5 bg-[#0078d4] px-2.5 text-white"><Database className="size-3.5" />Teradata · prod (read-only)</span>
      <span className="flex items-center gap-1 px-2.5"><GitBranch className="size-3.5" />main</span>
      <button onClick={onProblems} className="flex h-full items-center gap-1 px-2 hover:bg-[#2a2d2e]"><X className="size-3.5" />0 <AlertTriangle className="ml-1 size-3.5" />{problems}</button>
      <span className="flex-1" />
      <button onClick={onTera} className="flex h-full items-center gap-1.5 px-2.5 hover:bg-[#2a2d2e]">
        {s.busy ? <Loader2 className="size-3 animate-spin" /> : <AgentMark size={12} />}Tera: {s.busy ? `${s.busy}…` : stageLabel(s)}
      </button>
      <span className="hidden px-2.5 md:inline">Ln 7, Col 24</span>
      <span className="hidden px-2.5 md:inline">Python 3.11 (fraud)</span>
      <button onClick={onPanel} className="flex h-full items-center px-2 hover:bg-[#2a2d2e]" aria-label="Toggle panel"><PanelBottom className="size-3.5" /></button>
      <span className="flex h-full items-center px-2"><Bell className="size-3.5" /></span>
    </div>
  )
}

// ------------------------------------------------------------------ notifications (VS Code toasts)
function Toast({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.2 }}
      className="w-[440px] max-w-[calc(100vw-24px)] rounded-md border border-[#454545] bg-[#252526] p-3 text-[13px] text-[#cccccc] shadow-[0_4px_16px_rgba(0,0,0,0.5)]">
      <div className="flex gap-2.5">
        <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded bg-[#0b1240] text-white"><AgentMark size={13} className="text-white" live /></span>
        <div className="min-w-0 flex-1">{children}</div>
        <button onClick={onClose} aria-label="Dismiss" className="grid size-5 shrink-0 place-items-center rounded hover:bg-[#3c3c3c]"><X className="size-3.5" /></button>
      </div>
    </motion.div>
  )
}
const btn = (primary?: boolean) => cx('h-[26px] rounded-sm px-3 text-[13px]', primary ? 'bg-[#0078d4] text-white hover:bg-[#026ec1]' : 'bg-[#313131] text-[#cccccc] hover:bg-[#3c3c3c]')
function Toasts({ s, onOpenIncident }: { s: Scenario; onOpenIncident: () => void }) {
  const n = s.panelOpen || s.approvalOpen ? null : s.nudge
  // Like VS Code's own notifications, Tera's fade after a while; the chat keeps the full story.
  useEffect(() => { if (!n) return; const t = setTimeout(s.dismissNudge, 14000); return () => clearTimeout(t) }, [n?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pointer-events-none fixed right-3 bottom-8 z-40 flex flex-col items-end gap-2">
      <AnimatePresence>
        {n && (
          <div key={n.id} className="pointer-events-auto"><Toast onClose={s.dismissNudge}>
            <p className="font-semibold text-white">{n.title}</p>
            {n.body && <p className="mt-1 text-[#bbbbbb]">{n.body}</p>}
            <p className="mt-1 text-[12px] text-[#9d9d9d]">Source: Tera for Teradata</p>
            <div className="mt-2.5 flex flex-wrap justify-end gap-2">
              {[...n.actions].reverse().map(a => <button key={a.id + (a.payload ?? '')} className={btn(a.primary)} onClick={() => { onOpenIncident(); s.dismissNudge(); s.act(a.id, a.payload) }}>{a.label}</button>)}
              {!n.actions.length && <button className={btn(true)} onClick={() => { onOpenIncident(); s.dismissNudge() }}>Open incident</button>}
            </div>
          </Toast></div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ------------------------------------------------------------------ command palette
function Palette({ s, onClose, onIncident, onRestart, onOpen, onGuide }: { s: Scenario; onClose: () => void; onIncident: () => void; onRestart: () => void; onOpen: (t: TabId) => void; onGuide: () => void }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const [mode, setMode] = useState<'all' | 'scenario'>('all')
  const cmds = useMemo<{ label: string; hint: string; run: () => boolean | void }[]>(() => mode === 'scenario'
    ? VARIANTS.map(v => ({ label: v.label, hint: v.hint, run: () => { s.setVariant(v.id); onIncident() } }))
    : [
      { label: 'Tera: Open incident INC-2041', hint: '', run: onIncident },
      { label: 'Tera: Ask a question', hint: '', run: () => s.setPanelOpen(true) },
      { label: 'Tera: Walk me through the findings', hint: '', run: () => { onIncident(); s.act('tour') } },
      { label: 'Tera: Show fix options', hint: '', run: () => { onIncident(); s.act('options') } },
      { label: 'Tera: Show the guide again', hint: '', run: onGuide },
      { label: 'Tera: Switch demo scenario…', hint: 'prototype', run: () => { setMode('scenario'); setQ(''); setSel(0); return true } },
      { label: 'Tera: Restart prototype', hint: 'from Maya’s inbox', run: onRestart },
      // Quick open: every file in the repo, by name.
      ...(Object.keys(FILES) as FileId[]).map(f => ({ label: FILES[f].name, hint: FILES[f].path, run: () => onOpen(f) })),
    ], [mode, s, onIncident, onRestart, onOpen, onGuide])
  const list = cmds.filter(c => c.label.toLowerCase().includes(q.toLowerCase()))
  const run = (i: number) => { const c = list[i]; if (!c) return; const keep = c.run(); if (keep !== true) onClose() }
  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="absolute top-[42px] left-1/2 w-[600px] max-w-[calc(100vw-24px)] -translate-x-1/2 rounded-md border border-[#454545] bg-[#252526] p-1.5 text-[13px] shadow-[0_8px_24px_rgba(0,0,0,0.6)]">
        <input autoFocus value={q} onChange={e => { setQ(e.target.value); setSel(0) }} placeholder={mode === 'scenario' ? 'Pick a demo scenario' : 'Search files by name, or type a Tera command'}
          onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setSel(i => Math.min(i + 1, list.length - 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setSel(i => Math.max(i - 1, 0)) } if (e.key === 'Enter') run(sel) }}
          className="h-[26px] w-full rounded-sm border border-[#0078d4] bg-[#313131] px-2 text-[#cccccc] outline-none" />
        <ul className="mt-1 max-h-[320px] overflow-y-auto">
          {list.map((c, i) => (
            <li key={c.label + c.hint}><button onMouseEnter={() => setSel(i)} onClick={() => run(i)} className={cx('flex w-full items-center justify-between gap-3 rounded-sm px-2 py-1 text-left', i === sel ? 'bg-[#04395e] text-white' : 'text-[#cccccc]')}>
              <span>{c.label}{mode === 'scenario' && s.variant === VARIANTS.find(v => v.label === c.label)?.id && <span className="ml-2 text-[#9d9d9d]">current</span>}</span>
              <span className="truncate text-[12px] text-[#9d9d9d]">{c.hint}</span>
            </button></li>
          ))}
          {!list.length && <li className="px-2 py-1 text-[#9d9d9d]">No matching commands</li>}
        </ul>
        <p className="px-2 pt-1.5 pb-0.5 text-[11.5px] text-[#9d9d9d]">Tera’s commands and the repo’s files. Ctrl+P opens this any time.</p>
      </div>
    </div>
  )
}


// ------------------------------------------------------------------ menus
type MenuItem = { label: string; keys?: string; run?: () => void } | 'sep'
// A VS Code style menu. Items without an action show greyed, as unavailable ones do in the real editor.
function MenuList({ items, onClose, className }: { items: MenuItem[]; onClose: () => void; className?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div role="menu" className={cx('absolute z-50 min-w-[230px] rounded-md border border-[#454545] bg-[#1f1f1f] py-1 text-[13px] shadow-[0_8px_24px_rgba(0,0,0,0.6)]', className)}>
        {items.map((it, i) => it === 'sep' ? <div key={i} className="mx-2.5 my-1 h-px bg-[#454545]" /> : (
          <button key={it.label} role="menuitem" disabled={!it.run} onClick={() => { it.run?.(); onClose() }}
            className="flex w-full items-center justify-between gap-8 rounded-sm px-3 py-[3px] text-left whitespace-nowrap text-[#cccccc] enabled:hover:bg-[#0078d4] enabled:hover:text-white disabled:text-[#7a7a7a]">
            <span>{it.label}</span>{it.keys && <span className="text-[12px] opacity-70">{it.keys}</span>}
          </button>
        ))}
      </div>
    </>
  )
}

// The prototype's scenario switcher, the same six situations as the console's.
function ScenarioMenu({ s, onIncident, onRestart }: { s: Scenario; onIncident: () => void; onRestart: () => void }) {
  const cur = VARIANTS.find(v => v.id === s.variant)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <RailButton label={`Demo scenarios · ${cur?.label}`} tour="scenarios"><Layers className="size-[22px]" strokeWidth={1.5} /></RailButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" sideOffset={6} className="w-72">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Demo scenarios · prototype, simulated data</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={s.variant} onValueChange={v => { s.setVariant(v as typeof s.variant); onIncident() }}>
          {VARIANTS.map(v => (
            <DropdownMenuRadioItem key={v.id} value={v.id} className="items-start">
              <div><div className="text-[14px]">{v.label}</div><div className="text-[12.5px] text-muted-foreground">{v.hint}</div></div>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => s.setSpeed(s.speed === 1 ? 2 : 1)}><Gauge />Speed: {s.speed}× (switch to {s.speed === 1 ? 2 : 1}×)</DropdownMenuItem>
        <DropdownMenuItem onSelect={onRestart}><RotateCcw />Restart prototype</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// ------------------------------------------------------------------ Tera: the open incident and its one next step
function IncidentCard({ s, onIncident }: { s: Scenario; onIncident: () => void }) {
  const top = [...s.causes].sort((a, b) => b.confidence - a.confidence)[0]
  const blocked = (s.variant === 'low' || s.variant === 'conflict') && !s.flags.unblocked
  const go = (fn: () => void) => () => { onIncident(); fn() }
  // What Tera knows, in one line, and the one thing to do next.
  let line: ReactNode = stageLabel(s)
  let next: { label: string; run: () => void } | null = null
  if (s.stage === 'findings' && !s.busy && s.revealed && top) {
    if (s.variant === 'conflict' && blocked) line = 'Two causes tied: pipeline update or promotion'
    else if (s.variant === 'intended' && s.flags.round === 1) line = 'Planned change (CHG-3318) · no fix needed'
    else line = <>{blocked ? 'Best guess' : s.flags.round === 2 ? 'Found' : 'Likely cause'}: {top.title.charAt(0).toLowerCase() + top.title.slice(1)} · {top.confidence}% sure</>
    next = blocked ? { label: s.variant === 'low' ? 'Check pipeline logs again' : 'Check which merchants', run: go(() => s.act(s.variant === 'low' ? 'retry' : 'segment')) }
      : { label: s.variant === 'intended' && s.flags.round === 1 ? 'See options' : 'See fix options', run: go(() => s.act('options')) }
  } else if (s.stage === 'decision' && !s.approvalOpen) next = { label: 'Review and approve', run: go(() => { s.setView('decision'); s.act('approve-request') }) }
  else if (s.stage === 'reopened' && !s.busy) next = { label: 'See what Tera found', run: onIncident }
  else if (s.stage === 'resolved') next = { label: 'View incident report', run: go(() => s.setView('resolution')) }
  const last = s.recovery[s.recovery.length - 1]
  return (
    <div className="mx-2 mb-1 rounded px-2 py-1.5">
      <button onClick={onIncident} className="flex w-full flex-col gap-0.5 text-left">
        <span className="flex items-center gap-1.5"><span className={cx('size-2 rounded-full', s.stage === 'resolved' ? 'bg-[#89d185]' : 'bg-[#f14c4c]')} /><span className="font-medium text-white hover:underline">INC-2041</span><span className="text-[#9d9d9d]">fraud-score-v4.2</span></span>
        <span className="pl-3.5 text-[12px] text-[#cccccc]">{(s.stage === 'monitoring' || s.stage === 'resolved') && last ? `Precision ${last.toFixed(1)}% · was 83.0%` : 'Precision 91.1% → 83.0%'}</span>
        <span className="flex items-start gap-1 pl-3.5 text-[12px] leading-snug text-[#8FA6FF]">{(s.busy || s.stage === 'investigating' || s.stage === 'executing') && <Loader2 className="mt-0.5 size-3 shrink-0 animate-spin" />}<span>{line}</span></span>
      </button>
      {next && <button onClick={next.run} className={cx(btn(true), 'mt-2 ml-3.5 w-[calc(100%-14px)]')}>{next.label}</button>}
    </div>
  )
}

// ------------------------------------------------------------------ search across the repo
function SearchView({ onOpen }: { onOpen: (t: TabId) => void }) {
  const [q, setQ] = useState('')
  const hits = useMemo(() => {
    const ql = q.trim().toLowerCase()
    if (ql.length < 2) return []
    return (Object.keys(FILES) as FileId[]).map(id => ({ id, lines: FILES[id].text.split('\n').map((t, i) => ({ t, n: i + 1 })).filter(l => l.t.toLowerCase().includes(ql)) })).filter(f => f.lines.length)
  }, [q])
  const total = hits.reduce((a, f) => a + f.lines.length, 0)
  const mark = (t: string) => {
    const i = t.toLowerCase().indexOf(q.trim().toLowerCase())
    if (i < 0) return t
    const n = q.trim().length
    return <>{t.slice(0, i)}<span className="rounded-sm bg-[#623315] text-white">{t.slice(i, i + n)}</span>{t.slice(i + n)}</>
  }
  return (
    <>
      <ViewTitle>SEARCH</ViewTitle>
      <div className="px-3">
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search" aria-label="Search in files"
          className="h-[26px] w-full rounded-sm border border-[#3c3c3c] bg-[#313131] px-2 text-[13px] text-[#cccccc] outline-none placeholder:text-[#8b8b8b] focus:border-[#0078d4]" />
      </div>
      <p className="px-5 pt-2 text-[12px] text-[#9d9d9d]">
        {q.trim().length < 2 ? <>Try <button className="text-[#3794ff] hover:underline" onClick={() => setQ('merchant_category')}>merchant_category</button> or <button className="text-[#3794ff] hover:underline" onClick={() => setQ('v3.9')}>v3.9</button>.</>
          : total ? `${total} result${total === 1 ? '' : 's'} in ${hits.length} file${hits.length === 1 ? '' : 's'}` : 'No results found.'}
      </p>
      <div className="mt-1 min-h-0 flex-1 overflow-y-auto">
        {hits.map(f => (
          <div key={f.id}>
            <Row icon={fileIcon(FILES[f.id].lang)} onClick={() => onOpen(f.id)}
              label={<>{FILES[f.id].name} <span className="text-[12px] text-[#9d9d9d]">{FILES[f.id].path.split('/').slice(0, -1).join('/')}</span></>}
              hint={<span className="rounded-full bg-[#4d4d4d] px-1.5 text-[11px] text-white">{f.lines.length}</span>} />
            {f.lines.slice(0, 8).map(l => (
              <button key={l.n} onClick={() => onOpen(f.id)} title={`Line ${l.n}`} className="block w-full truncate py-[2px] pr-3 pl-9 text-left text-[12.5px] text-[#cccccc] hover:bg-[#2a2d2e]">{mark(l.t.trim())}</button>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

// ------------------------------------------------------------------ source control
// The repo's recent history. The 01:58 commit is the one Tera traced the drop to.
const COMMITS = [
  { msg: 'merchant_features_daily: taxonomy provider v3.9 (mcc-v5)', who: 'data-engineering', when: 'Sat 01:58', cause: true },
  { msg: 'train: add merchant_age_days feature', who: 'Maya', when: 'Fri 17:42' },
  { msg: 'serving: keep threshold at 0.72', who: 'Maya', when: '12 Nov' },
  { msg: 'fraud-score v4.2 release', who: 'Maya', when: '3 Nov' },
]
function ScmView({ dirty, committed, onCommit, onDiff }: { dirty: boolean; committed: boolean; onCommit: () => void; onDiff: () => void }) {
  const [msg, setMsg] = useState('Roll back merchant_features_daily to v3.8 (INC-2041)')
  const commits = committed ? [{ msg, who: 'Maya', when: 'just now', cause: false }, ...COMMITS] : COMMITS
  const commit = () => { if (dirty && msg.trim()) onCommit() }
  return (
    <>
      <ViewTitle>SOURCE CONTROL</ViewTitle>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="space-y-2 px-3 pb-3">
          <textarea value={dirty ? msg : ''} onChange={e => setMsg(e.target.value)} rows={2} disabled={!dirty} aria-label="Commit message"
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) commit() }}
            placeholder="Message (Ctrl+Enter to commit on 'main')"
            className="w-full resize-none rounded-sm border border-[#3c3c3c] bg-[#313131] px-2 py-1 text-[13px] text-[#cccccc] outline-none placeholder:text-[#8b8b8b] focus:border-[#0078d4] disabled:opacity-60" />
          <button onClick={commit} disabled={!dirty || !msg.trim()} className={cx(btn(true), 'flex w-full items-center justify-center gap-1.5 disabled:opacity-50')}><Check className="size-4" />Commit</button>
          {dirty && <p className="flex items-start gap-1.5 text-[12px] leading-snug text-[#9d9d9d]"><AgentMark size={12} className="mt-0.5 shrink-0 text-[#8FA6FF]" />Tera rolled this back in production after your approval. Commit it so the repo matches.</p>}
        </div>
        <Group title="Changes" right={dirty ? <span className="mr-2 rounded-full bg-[#4d4d4d] px-1.5 text-[11px] font-normal text-white">1</span> : undefined}>
          {dirty ? <Row depth={1} icon={fileIcon('yaml')} onClick={onDiff} label={<>config.yaml <span className="text-[12px] text-[#9d9d9d]">pipelines/merchant_features_daily</span></>} tone="text-[#e2c08d]" hint={<span className="text-[#e2c08d]">M</span>} />
            : <p className="px-6 py-1 text-[12px] text-[#9d9d9d]">{committed ? 'Working tree clean. Your rollback is committed on main.' : 'No changes.'}</p>}
        </Group>
        <Group title="Graph">
          {commits.map((c, i) => (
            <button key={c.msg + c.when} onClick={c.cause ? onDiff : undefined} className={cx('flex w-full items-start gap-2 px-3 py-1 text-left', c.cause && 'hover:bg-[#2a2d2e]')}>
              <GitCommitHorizontal className={cx('mt-0.5 size-3.5 shrink-0', i === 0 ? 'text-[#3794ff]' : 'text-[#9d9d9d]')} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] text-[#cccccc]">{c.msg}</span>
                <span className="block text-[11.5px] text-[#9d9d9d]">{c.who} · {c.when}</span>
                {c.cause && <span className="mt-0.5 flex items-center gap-1 text-[11.5px] text-[#8FA6FF]"><AgentMark size={10} />Tera: this commit caused INC-2041</span>}
              </span>
            </button>
          ))}
        </Group>
      </div>
    </>
  )
}

// A prototype control on the activity bar: an accent icon with a short label under it, so it reads as part of the demo, not the editor.
const RailButton = forwardRef<HTMLButtonElement, { label: string; tour?: string; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>>(
  function RailButton({ label, tour, children, className, ...rest }, ref) {
    const short = label.split(' · ')[0]
    return (
      <button ref={ref} {...rest} title={label} aria-label={label} data-tour={tour}
        className={cx('flex w-12 flex-col items-center gap-0.5 py-2 text-[#8FA6FF] hover:bg-[#2a2d2e] hover:text-white data-[state=open]:bg-[#2a2d2e] data-[state=open]:text-white', className)}>
        {children}
        <span className="text-center text-[9px] leading-[1.1] text-[#9d9d9d]">{short.replace(' ', '\n').split('\n').map(w => <span key={w} className="block">{w}</span>)}</span>
      </button>
    )
  })
