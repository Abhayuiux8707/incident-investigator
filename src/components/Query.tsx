import { useState } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import { FN_INFO, isNative, type Query } from '../data'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cx } from '../ui'
import { Badge } from '@/components/ui/badge'

// The function or SQL a check ran, as a quiet chip. Hover or focus it for a plain-language meaning.
export function FnChip({ fn, className }: { fn: string; className?: string }) {
  const chip = <Badge variant="secondary" tabIndex={FN_INFO[fn] ? 0 : undefined} className={cx('h-5 rounded-md px-1.5 text-[12px] font-normal text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none', FN_INFO[fn] && 'cursor-help', className)}>{fn}</Badge>
  if (!FN_INFO[fn]) return chip
  return (
    <Tooltip>
      <TooltipTrigger asChild>{chip}</TooltipTrigger>
      <TooltipContent className="max-w-[260px] text-[13px]">{FN_INFO[fn]}{isNative(fn) && ' A native Teradata function.'}</TooltipContent>
    </Tooltip>
  )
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
      className="inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-[12.5px] font-medium text-muted-foreground hover:bg-background hover:text-foreground">
      {done ? <Check className="size-3 text-ok" /> : <Copy className="size-3" />}{done ? 'Copied' : label}
    </button>
  )
}

// The exact query behind a finding. Maya can copy it and re-run it in the editor or any SQL client.
export function QueryBlock({ q, file, className }: { q: Query; file: string; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-md bg-muted', className)}>
      <div className="flex items-center gap-2 py-1 pr-1 pl-3">
        <span className="min-w-0 flex-1 py-0.5 text-[12.5px] leading-snug text-muted-foreground">
          {q.stats
            ? <>Scanned {q.stats.scanned} rows · returned {q.stats.returned} · {q.stats.secs} s · <span className="text-ok">no data left Teradata</span></>
            : 'Runs inside Teradata · re-run it in the editor or any SQL client'}
        </span>
        <CopyButton text={q.sql} />
        <button type="button" onClick={() => download(file, q.sql + '\n')}
          className="inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-[12.5px] font-medium text-muted-foreground hover:bg-background hover:text-foreground">
          <Download className="size-3" />.sql
        </button>
      </div>
      {isNative(q.fn) && <p className="px-3 pb-1 text-[12.5px] text-muted-foreground">Uses the native {q.fn} function instead of hand-written SQL, so it runs faster at this scale.</p>}
      <pre className="px-3 pt-0.5 pb-2.5 font-mono whitespace-pre-wrap break-words text-[12px] leading-relaxed text-ink2">{q.sql}</pre>
    </div>
  )
}
