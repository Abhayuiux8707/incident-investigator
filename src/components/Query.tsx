import { useState } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import type { Query } from '../data'
import { cx } from '../ui'
import { Badge } from '@/components/ui/badge'

// The function or SQL a check ran, shown as a quiet monospace chip.
export function FnChip({ fn, className }: { fn: string; className?: string }) {
  return <Badge variant="secondary" className={cx('h-5 rounded-md px-1.5 font-mono text-[11px] font-normal text-muted-foreground', className)}>{fn}</Badge>
}

export function download(name: string, text: string, type = 'application/sql') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1600) }}
      className="inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-[11.5px] font-medium text-muted-foreground hover:bg-background hover:text-foreground">
      {done ? <Check className="size-3 text-ok" /> : <Copy className="size-3" />}{done ? 'Copied' : label}
    </button>
  )
}

// The exact query behind a finding. Maya can copy it and re-run it in VS Code or any SQL client.
export function QueryBlock({ q, file, className }: { q: Query; file: string; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-md bg-muted', className)}>
      <div className="flex items-center gap-2 py-1 pr-1 pl-3">
        <span className="min-w-0 flex-1 py-0.5 text-[11.5px] leading-snug text-muted-foreground">Ran inside Teradata · re-run it in VS Code or any SQL client</span>
        <CopyButton text={q.sql} />
        <button type="button" onClick={() => download(file, q.sql + '\n')}
          className="inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-[11.5px] font-medium text-muted-foreground hover:bg-background hover:text-foreground">
          <Download className="size-3" />.sql
        </button>
      </div>
      <pre className="px-3 pt-0.5 pb-2.5 font-mono whitespace-pre-wrap break-words text-[11px] leading-relaxed text-ink2">{q.sql}</pre>
    </div>
  )
}
