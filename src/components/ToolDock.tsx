import { useState } from 'react'
import { Code2, Database, Moon, NotebookPen, Sun, X } from 'lucide-react'
import { Button, cx } from '../ui'
import { NotebookPanel, SqlPanel } from './Workbench'
import { CodeEditor } from './CodeEditor'

// The tools a data scientist already uses, docked beside the incident like a preview pane:
// Jupyter, a code editor and a SQL editor, each with its own light or dark theme.
export type ToolId = 'notebook' | 'vscode' | 'sql'
export const TOOLS: { id: ToolId; label: string; icon: typeof Code2 }[] = [
  { id: 'notebook', label: 'Jupyter', icon: NotebookPen },
  { id: 'vscode', label: 'Editor', icon: Code2 },
  { id: 'sql', label: 'SQL', icon: Database },
]

export function ToolDock({ tab, onTab, onClose }: { tab: ToolId; onTab: (t: ToolId) => void; onClose: () => void }) {
  const [dark, setDark] = useState(false)
  return (
    <div className={cx('flex h-full min-h-0 flex-col border-l bg-background text-foreground', dark && 'dark')}>
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b bg-muted/40 pr-2 pl-1">
        <div role="tablist" aria-label="Tools" className="flex h-full items-end gap-0.5">
          {TOOLS.map(t => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => onTab(t.id)}
              className={cx('flex h-9 items-center gap-1.5 rounded-t-md px-3 text-[13px] transition',
                tab === t.id ? 'bg-background font-medium text-foreground shadow-[0_-1px_0_var(--border),1px_0_0_var(--border),-1px_0_0_var(--border)]' : 'text-muted-foreground hover:text-foreground')}>
              <t.icon className="size-3.5" />{t.label}
            </button>
          ))}
        </div>
        <span className="flex items-center gap-0.5">
          <Button size="sm" variant="ghost" className="size-8 p-0 text-muted-foreground" onClick={() => setDark(d => !d)}
            aria-label={dark ? 'Use light theme' : 'Use dark theme'} title={dark ? 'Light theme' : 'Dark theme'}>{dark ? <Sun /> : <Moon />}</Button>
          <Button size="sm" variant="ghost" className="size-8 p-0 text-muted-foreground" onClick={onClose} aria-label="Close tools" title="Close"><X /></Button>
        </span>
      </div>
      <div className="@container min-h-0 flex-1">
        {/* all stay mounted so work survives switching tabs */}
        <div className={cx('h-full', tab !== 'notebook' && 'hidden')}><NotebookPanel /></div>
        <div className={cx('h-full', tab !== 'vscode' && 'hidden')}><CodeEditor /></div>
        <div className={cx('h-full', tab !== 'sql' && 'hidden')}><SqlPanel /></div>
      </div>
    </div>
  )
}
