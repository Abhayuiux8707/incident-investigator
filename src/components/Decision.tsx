import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, ChevronDown, CheckCircle2, Clock, GitCompare, ShieldCheck, Undo2, Users } from 'lucide-react'
import { BASE_RECALL } from '../data'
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
          subtitle="Each option was tested by replaying the last 56 hours of real traffic. Numbers with ≈ are estimated by the assistant; the rest are measured in Teradata." />
        <OptionsCompare options={s.options} chosen={chosen.id} recommended={s.recommended} disabled={locked} onChoose={id => s.setChosen(id as typeof s.chosen)} />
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
        <div className="mt-auto border-t px-5 py-3">
          {locked && s.approved.some(a => a.option.id === chosen.id) ? (
            <p className="flex items-center gap-2 py-1.5 text-[14px] text-ok"><CheckCircle2 size={15} />Approved by you. The result is on the Outcome tab.</p>
          ) : (<>
            <Button variant="primary" className="w-full" disabled={locked} onClick={() => s.act('approve-request')}>
              <ShieldCheck />Review and approve
            </Button>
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
  const noop = o.id === 'wait'
  const [plan, setPlan] = useState(false)
  const [rationale, setRationale] = useState('')
  const [reviewed, setReviewed] = useState(false)
  const [notify, setNotify] = useState(true)
  const ready = reviewed && (!overriding || rationale.trim().length >= 8)

  useEffect(() => { if (s.approvalOpen) { setRationale(''); setReviewed(false); setPlan(false) } }, [s.approvalOpen])

  const steps = o.id === 'retrain' ? ['Create a retraining job with the new merchant codes', 'Schedule validation and a side-by-side test']
    : o.id === 'wait' ? ['Record the decision. Nothing changes in production.']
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
              <Stat k="Precision" v="83.0%" sub="Stays at today’s level" />
              <Stat k="Fraud caught" v={`${BASE_RECALL}%`} sub="Unchanged" />
              <Stat k="Risk" v="High" sub="~1,900 false flags a day continue" />
            </> : <>
              <Stat k="Expected precision" v={`≈${o.precision.toFixed(1)}%`} sub="Today 83.0%" good />
              <Stat k="Expected fraud caught" v={`≈${o.recall.toFixed(1)}%`} sub={`Usually ${BASE_RECALL}%`} />
              <Stat k="Time to apply" v={o.time.replace('About ', '')} sub={`${o.risk} risk`} />
            </>}
          </div>

          {noop
            ? <p className="text-[14px] leading-relaxed text-ink2">Nothing changes in production. The assistant keeps watching and alerts you if precision falls below 82%.</p>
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
            <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-ink2">
              <Checkbox checked={reviewed} onCheckedChange={v => setReviewed(v === true)} />{noop ? 'I’ve reviewed the evidence' : 'I’ve reviewed the evidence and the rollback plan'}
            </label>
          </section>
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <Button onClick={() => s.act('approve-cancel')}>Cancel</Button>
          <Button variant="primary" disabled={!ready} onClick={() => s.act('approve', rationale.trim())}>{o.id === 'wait' ? 'Confirm' : 'Approve'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Stat({ k, v, sub, good }: { k: string; v: string; sub: string; good?: boolean }) {
  return (
    <div className="px-4 py-3">
      <div className="text-[13px] text-muted-foreground">{k}</div>
      <div className={cx('mt-0.5 text-[18px] font-semibold tabular-nums', good ? 'text-ok' : 'text-foreground')}>{v}</div>
      <div className="text-[13px] text-muted-foreground">{sub}</div>
    </div>
  )
}
