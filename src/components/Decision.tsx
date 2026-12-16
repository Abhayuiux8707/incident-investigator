import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, ChevronDown, CheckCircle2, Clock, GitCompare, Undo2, Users } from 'lucide-react'
import { BASE_RECALL, MIN_REASON, REPLAY } from '../data'
import { QueryBlock } from './Query'
import type { Scenario } from '../engine'
import { OptionsCompare } from './charts'
import { EXPAND, Expand, Button, Card, CardHeader, cx } from '../ui'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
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
          subtitle="Each option was tested by replaying the last 56 hours of real traffic. Numbers with ≈ are estimated by Tera; the rest are measured in Teradata." />
        <OptionsCompare options={s.options} chosen={chosen.id} recommended={s.recommended} disabled={locked} onChoose={id => s.setChosen(id as typeof s.chosen)} />
        <ReplayQuery id={chosen.id} />
      </Card>

      <Card className="flex flex-col @4xl:sticky @4xl:top-4">
        <CardHeader title="What happens" subtitle={chosen.action} />
        <dl className="space-y-2.5 px-5 pb-4 text-[14px]">
          <Row icon={<Users size={13} />} k="Affects" v={chosen.scope} />
          <Row icon={<Clock size={13} />} k="Takes" v={chosen.time} />
          <Row icon={<Undo2 size={13} />} k="To undo" v={chosen.rollback} />
          <Row icon={<AlertTriangle size={13} />} k="Keep in mind" v={chosen.note} />
        </dl>
        <AnimatePresence>
          {overriding && !locked && (
            <motion.div {...EXPAND}
              className="mx-5 mb-3 overflow-hidden rounded-md bg-warn-soft px-3 py-2 text-[13.5px] leading-relaxed text-warn">
              Not the recommended option. That’s fine: you’ll be asked for a short reason, for the record.
            </motion.div>
          )}
        </AnimatePresence>
        {/* the one approve button lives in the page header */}
        {locked && s.approved.some(a => a.option.id === chosen.id) && (
          <div className="mt-auto border-t px-5 py-3">
            <p className="flex items-center gap-2 py-1.5 text-[14px] text-ok"><CheckCircle2 size={15} className="shrink-0" />Approved by you. The result is on the Outcome tab.</p>
          </div>
        )}
      </Card>
    </div>
  )
}

// The query behind the selected option's estimate. Options with nothing to replay (wait, retrain) show nothing.
function ReplayQuery({ id }: { id: keyof typeof REPLAY }) {
  const [open, setOpen] = useState(false)
  const q = REPLAY[id]
  if (!q) return null
  return (
    <div className="border-t px-5 py-3">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="flex items-center gap-1.5 text-[13.5px] font-medium text-primary hover:underline">
        See the replay query<ChevronDown size={14} className={cx('transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && <motion.div {...EXPAND} className="overflow-hidden"><QueryBlock q={q} file={`INC-2041-replay-${id}.sql`} className="mt-2.5" /></motion.div>}
      </AnimatePresence>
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
  const noop = o.id === 'wait' || o.id === 'accept'
  const planned = o.id === 'accept'
  const [plan, setPlan] = useState(false)
  const [rationale, setRationale] = useState('')
  const [ack, setAck] = useState(false)
  const [notify, setNotify] = useState(true)
  const confirmed = noop || ack
  const needsReason = overriding && rationale.trim().length < MIN_REASON
  const ready = confirmed && !needsReason

  useEffect(() => { if (s.approvalOpen) { setRationale(''); setAck(false); setPlan(false) } }, [s.approvalOpen])

  const steps = o.id === 'retrain' ? ['Create a retraining job with the new merchant codes', 'Schedule validation and a side-by-side test']
    : o.id === 'wait' ? ['Record the decision. Nothing changes in production.']
    : planned ? ['Record the drop as expected, linked to CHG-3318', 'Hold this alert until v4.3 ships on Wednesday', 'Alert you if precision falls below 82%']
      : ['Save the current setup so it can be rolled back', o.action, 'Check the change worked, then watch precision for 2 hours']

  return (
    <Dialog open={s.approvalOpen} onOpenChange={open => !open && s.act('approve-cancel')}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-[560px]">
        <DialogHeader className="px-6 pt-6 pb-4 text-left">
          <DialogTitle className="text-[18px]">{o.title}</DialogTitle>
          <DialogDescription>{o.action}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 pb-5">
          <div className="grid grid-cols-3 divide-x rounded-lg border">
            {noop ? <>
              <Stat k="Precision" v="83.0%" sub={planned ? 'As planned until Wed' : 'Stays at today’s level'} />
              <Stat k="Fraud caught" v={`${BASE_RECALL}%`} sub="Unchanged (early estimate)" />
              {planned ? <Stat k="Risk" v="Low" sub="Agreed in CHG-3318" /> : <Stat k="Risk" v="High" sub="1,900 extra false flags a day" />}
            </> : <>
              <Stat k="Precision" v={`≈${o.precision.toFixed(1)}%`} sub="Today 83.0%" good />
              <Stat k="Fraud caught" v={`≈${o.recall.toFixed(1)}%`} sub={`Usually ${BASE_RECALL}%`} />
              <Stat k="Time to apply" v={o.time.replace('About ', '')} sub={`${o.risk} risk`} />
            </>}
          </div>

          {noop
            ? <p className="text-[14px] leading-relaxed text-ink2">{planned ? 'Nothing changes in production. The alert is held until v4.3 ships on Wednesday, and Tera tells you at once if precision falls below the 82% floor.' : 'Nothing changes in production. Tera keeps watching and alerts you if precision falls below 82%.'}</p>
            : <>
              <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-[14px]">
                <dt className="text-muted-foreground">Scope</dt><dd className="text-foreground">{o.scope}</dd>
                <dt className="text-muted-foreground">Rollback</dt><dd className="text-foreground">{o.rollback}</dd>
              </dl>
              <div className="rounded-lg border">
                <button type="button" onClick={() => setPlan(v => !v)} aria-expanded={plan}
                  className="flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-[14px] font-medium text-foreground hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
                  Execution plan · {steps.length} steps
                  <ChevronDown size={15} className={cx('text-muted-foreground transition-transform duration-300', plan && 'rotate-180')} />
                </button>
                <Expand open={plan}>
                  <ol className="space-y-2 border-t px-3.5 py-3 text-[14px] text-ink2">
                    {steps.map((t, i) => <li key={i} className="flex gap-2.5"><span className="w-4 shrink-0 text-muted-foreground tabular-nums">{i + 1}.</span>{t}</li>)}
                  </ol>
                </Expand>
              </div>
            </>}

          <section className="space-y-3">
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-[14px] font-medium text-foreground">
                Reason {overriding ? <span className="font-normal text-warn">Required: not the recommended option</span> : <span className="font-normal text-muted-foreground">Optional</span>}
              </span>
              <Textarea value={rationale} onChange={e => setRationale(e.target.value)} rows={2}
                placeholder={noop ? 'e.g. Waiting for data engineering to confirm the cause first.' : overriding ? 'e.g. Fraud Ops needs relief now; the undo needs sign-off from data engineering.' : 'Add a note for the record'}
                className="min-h-0 resize-none text-[14px]" />
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-ink2">
              <Checkbox checked={notify} onCheckedChange={v => setNotify(v === true)} />{noop ? 'Tell Fraud Operations in #fraud-ops about this decision' : 'Tell Fraud Operations in #fraud-ops when it’s done'}
            </label>
          </section>

          {!noop && (
            <label className={cx('flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors',
              ack ? 'border-primary/40 bg-primary/5' : 'border-warn/40 bg-warn-soft')}>
              <Checkbox checked={ack} onCheckedChange={v => setAck(v === true)} className="mt-0.5 size-[18px] bg-background" />
              <span>
                <span className="flex items-center gap-1.5 text-[14px] font-medium text-foreground">
                  {!ack && <AlertTriangle size={15} className="shrink-0 text-warn" />}This changes production
                </span>
                <span className="mt-0.5 block text-[14px] leading-relaxed text-ink2">I’ve reviewed the evidence and approve this change.</span>
              </span>
            </label>
          )}
        </div>
        <DialogFooter className="items-center border-t px-6 py-4">
          {!ready && <span className="mr-auto text-[13px] text-muted-foreground">{needsReason ? 'Add a reason to continue' : 'Tick the box above to approve'}</span>}
          <Button onClick={() => s.act('approve-cancel')}>Cancel</Button>
          <Button variant="primary" disabled={!ready} onClick={() => s.act('approve', rationale.trim(), { confirmed })}>{noop ? 'Confirm' : 'Approve'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Stat({ k, v, sub, good }: { k: string; v: string; sub: string; good?: boolean }) {
  return (
    <div className="min-w-0 px-4 py-3">
      <div className="truncate text-[13px] text-muted-foreground">{k}</div>
      <div className={cx('mt-0.5 text-[18px] font-semibold tabular-nums', good ? 'text-ok' : 'text-foreground')}>{v}</div>
      <div className="truncate text-[13px] text-muted-foreground">{sub}</div>
    </div>
  )
}
