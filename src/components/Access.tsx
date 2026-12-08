import { ShieldCheck } from 'lucide-react'
import { SOURCES, SOURCE_ORDER } from '../data'
import { Button, SourceIcon } from '../ui'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

// What the assistant can read and change. Lives in the assistant's own header.
export function AccessMenu() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost" className="size-8 p-0" aria-label="What the assistant can access" title="What the assistant can access"><ShieldCheck /></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(420px,calc(100vw-24px))] p-4">
        <div className="text-[13.5px] font-semibold">What the assistant can access</div>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">The assistant decides what to check. Teradata runs every check in-database, so the data never leaves it. It can’t change anything on its own.</p>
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
          <li>• It sees only results: summaries and statistics. You can open and re-run every query it ran.</li>
          <li>• Customer details are masked before analysis (for example, card ••••4821).</li>
          <li>• Production changes are made by a separate service, only after the model owner approves.</li>
          <li>• Every read, decision and change is kept in the audit log for 7 years.</li>
        </ul>
      </PopoverContent>
    </Popover>
  )
}
