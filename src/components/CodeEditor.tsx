import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, FileCode2, FileText, Files, GitBranch, Search, Undo2, Check } from 'lucide-react'
import { AgentMark, Button, cx } from '../ui'
import { TerraCaret } from './Workbench'

// ------------------------------------------------------------------ a code editor, docked in the platform
// Maya's repo for the fraud model. Terra can draft the rollback right in the pipeline config,
// typing in front of her like a collaborator; nothing is deployed until she approves it in the incident.
type FileId = 'config' | 'transform' | 'serving' | 'readme'
const FILES: Record<FileId, { path: string; lang: 'yaml' | 'py' | 'md'; text: string }> = {
  config: { path: 'pipelines/merchant_features_daily/config.yaml', lang: 'yaml', text: `# merchant_features_daily: builds merchant features for fraud-score
job: merchant_features_daily
schedule: "0 2 * * *"            # daily at 02:00 IST
source:
  provider: merchant_taxonomy
  version: v3.9                  # changed Sat 02:00, new taxonomy provider
output:
  table: fraud.features_scored
  columns: [merchant_id, merchant_category, merchant_age_days]
on_unknown_category: set_null
backfill_hours: 56
owner: data-engineering` },
  transform: { path: 'pipelines/merchant_features_daily/transform.py', lang: 'py', text: `from teradataml import DataFrame

def merchant_category(df: DataFrame, taxonomy: DataFrame) -> DataFrame:
    # Map raw merchant codes to categories using the taxonomy table
    joined = df.join(taxonomy, on="merchant_code", how="left")
    # Codes missing from the taxonomy come back empty (set_null)
    return joined.select(["merchant_id", "merchant_category"])` },
  serving: { path: 'models/fraud_score_v4_2/serving.yaml', lang: 'yaml', text: `model: fraud-score-v4.2
endpoint: /score/card
threshold: 0.72                  # unchanged since 12 Nov
features: 42
fallback_on_missing: default_value` },
  readme: { path: 'README.md', lang: 'md', text: `# fraud-model

Card fraud scoring for production traffic.
Pipelines run inside Teradata; see pipelines/ for feature jobs.` },
}
const TREE: { dir: string; files: FileId[] }[] = [
  { dir: 'pipelines/merchant_features_daily', files: ['config', 'transform'] },
  { dir: 'models/fraud_score_v4_2', files: ['serving'] },
  { dir: '', files: ['readme'] },
]
const EDIT_LINE = 5
const AFTER = '  version: v3.8                  # rolled back by Terra for INC-2041 (draft)'

// Small, theme-aware highlighting: comments, keys, strings, keywords.
function highlight(line: string, lang: 'yaml' | 'py' | 'md'): ReactNode {
  const hash = lang === 'md' ? -1 : line.indexOf('#')
  const code = hash >= 0 ? line.slice(0, hash) : line
  const comment = hash >= 0 ? line.slice(hash) : ''
  let body: ReactNode = code
  if (lang === 'md') body = <span className={line.startsWith('#') ? 'font-semibold text-sky-700 dark:text-sky-300' : ''}>{line}</span>
  else if (lang === 'yaml') {
    const m = code.match(/^(\s*-?\s*)([\w.]+)(:)(.*)$/)
    if (m) body = <>{m[1]}<span className="text-sky-700 dark:text-sky-300">{m[2]}</span>{m[3]}<span className="text-amber-700 dark:text-amber-200">{m[4]}</span></>
  } else {
    body = code.split(/(\b(?:from|import|def|return|as)\b|"[^"]*")/).map((t, i) =>
      /^(from|import|def|return|as)$/.test(t) ? <span key={i} className="text-violet-700 dark:text-violet-300">{t}</span>
        : t.startsWith('"') ? <span key={i} className="text-amber-700 dark:text-amber-200">{t}</span> : t)
  }
  return <>{body}{comment && <span className="text-emerald-700/80 italic dark:text-emerald-300/70">{comment}</span>}</>
}

export function CodeEditor() {
  const [open, setOpen] = useState<FileId>('config')
  const [tabs, setTabs] = useState<FileId[]>(['config', 'transform'])
  const [config, setConfig] = useState(FILES.config.text)
  const [caret, setCaret] = useState<number | null>(null) // column on EDIT_LINE while Terra types
  const [phase, setPhase] = useState<'idle' | 'typing' | 'review' | 'kept'>('idle')
  const timer = useRef<number | null>(null)
  useEffect(() => () => { if (timer.current) clearInterval(timer.current) }, [])

  const file = FILES[open]
  const text = open === 'config' ? config : file.text
  const lines = text.split('\n')
  const openFile = (f: FileId) => { setOpen(f); setTabs(t => (t.includes(f) ? t : [...t, f])) }

  // Terra deletes back to "v3." then types the new version and a note, one character at a time.
  const draft = () => {
    openFile('config')
    const before = FILES.config.text.split('\n')[EDIT_LINE]
    const keep = '  version: v3.'
    const frames: string[] = []
    for (let n = before.length; n >= keep.length; n -= 2) frames.push(before.slice(0, n))
    for (let n = keep.length; n <= AFTER.length; n += 1) frames.push(AFTER.slice(0, n))
    let i = 0
    setPhase('typing')
    requestAnimationFrame(() => document.querySelector('[data-terra-line]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
    timer.current = window.setInterval(() => {
      const cur = frames[i]
      setConfig(c => { const ls = c.split('\n'); ls[EDIT_LINE] = cur; return ls.join('\n') })
      setCaret(cur.length)
      i += 1
      if (i >= frames.length) { if (timer.current) clearInterval(timer.current); setCaret(null); setPhase('review') }
    }, 32)
  }
  const undo = () => { setConfig(FILES.config.text); setPhase('idle') }

  return (
    <section className="flex h-full min-h-0 flex-col bg-background text-foreground" aria-label="Code editor">
      <div className="flex min-h-0 flex-1">
        {/* activity bar */}
        <nav aria-label="Editor views" className="flex w-11 shrink-0 flex-col items-center gap-1 border-r bg-muted/40 py-2 text-muted-foreground">
          <span className="grid size-8 place-items-center rounded-md bg-muted text-foreground"><Files className="size-[18px]" /></span>
          <span className="grid size-8 place-items-center"><Search className="size-[18px]" /></span>
          <span className="grid size-8 place-items-center"><GitBranch className="size-[18px]" /></span>
        </nav>
        {/* explorer */}
        <div className="hidden w-48 shrink-0 overflow-y-auto border-r bg-muted/20 py-2 text-[13px] @lg:block">
          <div className="px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">fraud-model</div>
          {TREE.map(g => (
            <div key={g.dir}>
              {g.dir && <div className="flex items-center gap-1 px-2 py-1 text-ink2"><ChevronDown className="size-3.5" /><span className="truncate">{g.dir}</span></div>}
              {g.files.map(f => (
                <button key={f} onClick={() => openFile(f)} aria-current={open === f}
                  className={cx('flex w-full items-center gap-1.5 py-1 pr-2 text-left', g.dir ? 'pl-7' : 'pl-3', open === f ? 'bg-primary/10 text-foreground' : 'text-ink2 hover:bg-muted/60')}>
                  {FILES[f].lang === 'md' ? <FileText className="size-3.5 shrink-0" /> : <FileCode2 className="size-3.5 shrink-0" />}
                  <span className="truncate">{FILES[f].path.split('/').pop()}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        {/* editor */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-9 shrink-0 items-end overflow-x-auto border-b bg-muted/30" role="tablist">
            {tabs.map(t => (
              <button key={t} role="tab" aria-selected={open === t} onClick={() => setOpen(t)}
                className={cx('h-9 shrink-0 border-r px-3 text-[12.5px]', open === t ? 'bg-background text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {FILES[t].path.split('/').pop()}{t === 'config' && phase === 'review' && <span className="ml-1.5 text-agent-accent">●</span>}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1 border-b px-3 py-1 text-[12px] text-muted-foreground">
            {file.path.split('/').map((p, i, a) => <span key={i} className="flex items-center gap-1">{p}{i < a.length - 1 && <ChevronRight className="size-3" />}</span>)}
          </div>
          {open === 'config' && phase === 'idle' && (
            <div className="flex shrink-0 items-center justify-between gap-3 border-b bg-agent-accent/8 px-3 py-2 text-[13px]">
              <span className="text-ink2">Terra can draft the rollback for INC-2041 in this file.</span>
              <Button size="sm" onClick={draft}><AgentMark size={16} />Let Terra draft it</Button>
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-auto py-2 font-mono text-[13px] leading-6">
            {lines.map((l, i) => {
              const edited = open === 'config' && i === EDIT_LINE && phase !== 'idle'
              return (
                <div key={i} data-terra-line={edited ? '' : undefined} className={cx('flex pr-4 transition-colors duration-500', edited && (phase === 'typing' ? 'bg-agent-accent/10 shadow-[inset_2px_0_0_var(--agent-accent)]' : 'bg-ok/10 shadow-[inset_2px_0_0_var(--ok)]'))}>
                  <span className="w-11 shrink-0 pr-3 text-right text-muted-foreground/70 tabular-nums select-none">{i + 1}</span>
                  <span className="whitespace-pre">
                    {edited && caret !== null ? <>{highlight(l.slice(0, caret), file.lang)}<TerraCaret /></> : highlight(l, file.lang)}
                  </span>
                </div>
              )
            })}
          </div>
          {open === 'config' && (phase === 'review' || phase === 'kept') && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-[13px]">
              <span className="text-ink2">{phase === 'review' ? 'Terra changed 1 line. It’s a draft: nothing deploys until you approve the fix in the incident.' : 'Draft kept on branch terra/inc-2041-rollback.'}</span>
              {phase === 'review' && <span className="flex gap-2"><Button size="sm" variant="ghost" onClick={undo}><Undo2 />Undo</Button><Button size="sm" variant="primary" onClick={() => setPhase('kept')}><Check />Keep draft</Button></span>}
            </div>
          )}
        </div>
      </div>
      {/* status bar */}
      <div className="flex h-6 shrink-0 items-center justify-between bg-primary px-3 text-[11.5px] text-primary-foreground">
        <span className="flex items-center gap-1.5"><GitBranch className="size-3" />{phase === 'kept' ? 'terra/inc-2041-rollback' : 'main'}</span>
        <span>Teradata: vantage-prod · {file.lang === 'py' ? 'Python' : file.lang === 'yaml' ? 'YAML' : 'Markdown'}</span>
      </div>
    </section>
  )
}
