import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Clock, FileText, GitCompare, RotateCcw, ShieldCheck, Undo2, Users } from 'lucide-react'
import { BASE_RECALL } from '../data'
import type { Scenario } from '../engine'
import { OptionsCompare } from './charts'
import { Button, Card, CardHeader, cx } from '../ui'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'

export function DecisionRoom({ s }: { s: Scenario }) {
  const chosen = s.options.find(o => o.id === s.chosen) ?? s.options[0]
  const overriding = chosen.id !== s.recommended
  const locked = s.stage !== 'decision'

  return (
    <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader icon={<GitCompare size={15} />} title="Fix options"
          subtitle="Each option was tested by replaying the last 56 hours of real traffic." />
        <OptionsCompare options={s.options} chosen={chosen.id} recommended={s.recommended} disabled={locked} onChoose={id => s.setChosen(id as typeof s.chosen)} />
      </Card>

      <Card className="flex flex-col @4xl:sticky @4xl:top-4">
        <CardHeader title="What happens" subtitle={chosen.action} />
        <dl className="space-y-2.5 px-5 pb-4 text-[13px]">
          <Row icon={<Users size={13} />} k="Affects" v={chosen.scope} />
          <Row icon={<Clock size={13} />} k="Takes" v={chosen.time} />
          <Row icon={<Undo2 size={13} />} k="To undo" v={chosen.rollback} />
          <Row icon={<AlertTriangle size={13} />} k="Keep in mind" v={chosen.note} />
        </dl>
        <AnimatePresence>
          {overriding && !locked && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="mx-5 mb-3 overflow-hidden rounded-md bg-warn-soft px-3 py-2 text-[12.5px] leading-relaxed text-warn">
              Not the recommended option. That’s fine: you’ll be asked for a short reason, for the record.
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mt-auto border-t px-5 py-3">
          {locked && s.approved.some(a => a.option.id === chosen.id) ? (
            <p className="flex items-center gap-2 py-1.5 text-[13px] text-ok"><CheckCircle2 size={15} />Approved by you. The result is on the Outcome tab.</p>
          ) : (<>
            <Button variant="primary" className="w-full" disabled={locked} onClick={() => s.act('approve-request')}>
              <ShieldCheck />Review and approve
            </Button>
            <p className="mt-2 text-center text-[12px] text-muted-foreground">Nothing changes until you approve. Every step is logged.</p>
          </>)}
        </div>
      </Card>
    </div>
  )
}

function Row({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) {
  return (
    <div className="grid grid-cols-[104px_1fr] gap-3">
      <dt className="flex items-center gap-1.5 text-muted-foreground">{icon}{k}</dt>
      <dd className="text-foreground">{v}</dd>
    </div>
  )
}

// ------------------------------------------------------------------ approval
export function ApprovalSheet({ s }: { s: Scenario }) {
  const o = s.options.find(x => x.id === s.chosen) ?? s.options[0]
  const overriding = o.id !== s.recommended
  const [rationale, setRationale] = useState('')
  const [reviewed, setReviewed] = useState(false)
  const [notify, setNotify] = useState(true)
  const ready = reviewed && (!overriding || rationale.trim().length >= 8)

  useEffect(() => { if (s.approvalOpen) { setRationale(''); setReviewed(false) } }, [s.approvalOpen])

  const steps = o.id === 'retrain' ? ['Create a retraining job with the new merchant codes', 'Schedule validation and a side-by-side test']
    : o.id === 'wait' ? ['Record the decision. Nothing changes in production.']
      : ['Save the current setup so it can be rolled back', o.action, 'Check the change worked, then watch precision for 2 hours']

  return (
    <Sheet open={s.approvalOpen} onOpenChange={open => !open && s.act('approve-cancel')}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-[500px]">
        <SheetHeader className="border-b px-6 py-5">
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-primary"><ShieldCheck size={13} />Needs your approval</div>
          <SheetTitle className="text-[18px]">{o.title}</SheetTitle>
          <SheetDescription>{o.action}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-3 gap-2">
            <Stat k="Precision" v={`≈${o.precision.toFixed(1)}%`} sub="estimate · now 83.0%" good />
            <Stat k="Fraud caught" v={`≈${o.recall.toFixed(1)}%`} sub={`estimate · normally ${BASE_RECALL}%`} />
            <Stat k="Takes" v={o.time} sub={`${o.risk.toLowerCase()} risk`} />
          </div>

          <section>
            <h4 className="mb-2 text-[12.5px] font-medium text-foreground">What will happen</h4>
            <ol className="space-y-2 text-[13px] text-ink2">
              {steps.map((t, i) => <li key={i} className="flex gap-2.5"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-sm bg-muted font-mono text-[10.5px] text-muted-foreground">{i + 1}</span>{t}</li>)}
            </ol>
          </section>

          <section className="grid grid-cols-2 gap-3 text-[12.5px]">
            <Box icon={<Users size={13} />} k="Affects" v={o.scope} />
            <Box icon={<RotateCcw size={13} />} k="To undo" v={o.rollback} />
          </section>

          <section className="space-y-3">
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-[12.5px] font-medium text-foreground">
                Reason {overriding ? <span className="font-normal text-warn">Required: not the recommended option</span> : <span className="font-normal text-muted-foreground">Optional</span>}
              </span>
              <Textarea value={rationale} onChange={e => setRationale(e.target.value)} rows={3}
                placeholder={overriding ? 'e.g. Fraud Ops needs relief now; the undo needs sign-off from data engineering.' : 'Add a note for the record'}
                className="resize-none text-[13px]" />
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink2">
              <Checkbox checked={notify} onCheckedChange={v => setNotify(v === true)} />Tell Fraud Operations in #fraud-ops when it’s done
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink2">
              <Checkbox checked={reviewed} onCheckedChange={v => setReviewed(v === true)} />I’ve reviewed the evidence and the rollback plan
            </label>
          </section>

          <div className="flex items-start gap-2 text-[12px] leading-relaxed text-muted-foreground">
            <FileText size={13} className="mt-0.5 shrink-0" />
            Saved to the audit log with the evidence, your reason and the result. Signed as Maya, Data Scientist.
          </div>
        </div>

        <SheetFooter className="border-t px-6 py-4">
          <HoldButton disabled={!ready} onConfirm={() => s.act('approve', rationale.trim())} label={o.id === 'wait' ? 'Hold to confirm' : 'Hold to approve'} />
          <div className="flex items-center justify-between text-[12px] text-muted-foreground">
            <span>Press and hold, or hold <kbd className="font-mono">Space</kbd></span>
            <button onClick={() => s.act('approve-cancel')} className="hover:text-foreground">Cancel</button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function Stat({ k, v, sub, good }: { k: string; v: string; sub: string; good?: boolean }) {
  return (
    <div className="rounded-md bg-muted/60 px-3 py-2.5">
      <div className="text-[11.5px] text-muted-foreground">{k}</div>
      <div className={cx('text-[17px] font-semibold tabular-nums', good ? 'text-ok' : 'text-foreground')}>{v}</div>
      <div className="text-[11px] text-muted-foreground">{sub}</div>
    </div>
  )
}
function Box({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) {
  return <div className="rounded-md bg-muted/60 px-3 py-2.5"><div className="mb-1 flex items-center gap-1.5 text-muted-foreground">{icon}{k}</div><div className="text-foreground">{v}</div></div>
}

function HoldButton({ disabled, onConfirm, label }: { disabled: boolean; onConfirm: () => void; label: string }) {
  // Completion runs on a timer and the fill is a CSS transition, so approval
  // never depends on animation-frame timing (throttled in background tabs).
  const [holding, setHolding] = useState(false)
  const timer = useRef<number | null>(null)
  const DUR = 1100
  const begin = () => {
    if (disabled || timer.current) return
    setHolding(true)
    timer.current = window.setTimeout(() => { timer.current = null; onConfirm() }, DUR)
  }
  const end = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    setHolding(false)
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  return (
    <button disabled={disabled}
      onPointerDown={begin} onPointerUp={end} onPointerLeave={end}
      onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); begin() } }}
      onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') end() }}
      className="relative h-11 w-full overflow-hidden rounded-md bg-primary/12 text-[14px] font-semibold text-primary ring-1 ring-primary/40 transition ring-inset focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45">
      <span className="absolute inset-y-0 left-0 bg-primary"
        style={{ width: holding ? '100%' : '0%', transition: holding ? `width ${DUR}ms linear` : 'width 180ms ease-out' }} />
      <span className={cx('relative flex items-center justify-center gap-2 transition-colors', holding && 'text-primary-foreground delay-300')}><ShieldCheck size={15} />{disabled ? 'Complete the checks above' : label}</span>
    </button>
  )
}
