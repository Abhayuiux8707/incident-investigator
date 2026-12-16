import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ACCEPT_OPTION, CAUSE_META, causesFor, MIN_REASON, OPTIONS, RESTORE_OPTION, SOURCE_ORDER, SOURCES, SPOTS, hourToDate,
  type Cause, type CauseId, type OptionId, type RemediationOption, type SourceId, type SourceStatus, type SpotId, type Variant,
} from './data'

export type Stage = 'investigating' | 'findings' | 'decision' | 'executing' | 'monitoring' | 'reopened' | 'resolved'
export type View = 'investigation' | 'decision' | 'resolution' | 'audit'

export type MsgCard = { kind: 'trend' } | { kind: 'evidence'; cause: CauseId } | { kind: 'options' }
export type MsgAction = { id: string; label: string; primary?: boolean; payload?: string }
export type Bullet = string | { t: string; spot: SpotId }
export type Msg = {
  id: number
  role: 'agent' | 'user' | 'system' | 'ravi'
  kind?: 'action'
  text: string
  bullets?: Bullet[]
  bulletsLabel?: string
  tone?: 'default' | 'warn' | 'ok' | 'bad'
  actions?: MsgAction[]
  spot?: SpotId
  headline?: string // short line used when the message surfaces as a nudge
  nudgeActions?: MsgAction[]
  card?: MsgCard // data shown inside the conversation
  at: number // clock minutes
}
export type Nudge = { id: number; title: string; body?: string; tone: Msg['tone']; actions: MsgAction[]; spot?: SpotId }
export type AuditEntry = { id: number; at: number; actor: 'Agent' | 'Maya' | 'System' | 'Ravi'; text: string; kind: 'read' | 'decision' | 'write' | 'note'; detail?: string; spot?: SpotId }
export type ExecStep = { label: string; state: 'pending' | 'running' | 'done' }
export type Spot = { id: SpotId; note: string; step?: string; n: number }

const MON_0902 = hourToDate(69 + 2 / 60).getTime()
export const clockDate = (min: number) => new Date(MON_0902 + min * 60_000)

type Flags = { expected: boolean; challenged: boolean; context: boolean; reopened: boolean; unblocked: boolean; ravi: 'none' | 'drafting' | 'sent' | 'replied'; round: 1 | 2; disputed: CauseId[]; scheduled: boolean }
const initialFlags: Flags = { expected: false, challenged: false, context: false, reopened: false, unblocked: false, ravi: 'none', round: 1, disputed: [], scheduled: false }

export function useScenario() {
  const [variant, setVariantState] = useState<Variant>('standard')
  const [speed, setSpeed] = useState(1)
  const [stage, setStage] = useState<Stage>('investigating')
  const [view, setView] = useState<View>('investigation')
  const [sources, setSources] = useState<Record<SourceId, SourceStatus>>(() => allSources('queued'))
  const [revealed, setRevealed] = useState(false)
  const [flags, setFlags] = useState<Flags>(initialFlags)
  const [feed, setFeed] = useState<Msg[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [clock, setClock] = useState(0)
  const [chosen, setChosen] = useState<OptionId | null>(null)
  const [approved, setApproved] = useState<{ option: RemediationOption; rationale: string; overrode: boolean }[]>([])
  const [approvalOpen, setApprovalOpenState] = useState(false)
  const approvalOpenRef = useRef(false)
  const setApprovalOpen = useCallback((open: boolean) => { approvalOpenRef.current = open; setApprovalOpenState(open) }, [])
  const [exec, setExec] = useState<ExecStep[]>([])
  const [recovery, setRecovery] = useState<number[]>([])
  const [focusCause, setFocusCause] = useState<CauseId | null>(null)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [panelOpen, setPanelOpenState] = useState(false)
  const [nudge, setNudge] = useState<Nudge | null>(null)
  const [unread, setUnread] = useState(0)
  const [spot, setSpot] = useState<Spot | null>(null)
  const [focus, setFocus] = useState<[number, number] | null>(null)
  const [overlay, setOverlay] = useState<'latency' | null>(null)
  const [touring, setTouring] = useState(false)

  const timers = useRef<number[]>([])
  const tourTimers = useRef<number[]>([])
  const spotTimer = useRef<number | null>(null)
  const ids = useRef(1)
  const speedRef = useRef(speed); speedRef.current = speed
  const clockRef = useRef(0)
  const variantRef = useRef(variant); variantRef.current = variant
  const flagsRef = useRef(flags); flagsRef.current = flags
  const chosenRef = useRef<OptionId | null>(null); chosenRef.current = chosen
  const panelRef = useRef(panelOpen); panelRef.current = panelOpen

  const later = useCallback((ms: number, fn: () => void) => {
    const id = window.setTimeout(() => { timers.current = timers.current.filter(t => t !== id); fn() }, ms / speedRef.current)
    timers.current.push(id)
  }, [])
  const tick = (min = 1) => { clockRef.current += min; setClock(clockRef.current) }

  const say = useCallback((m: Omit<Msg, 'id' | 'at'>) => {
    const id = ids.current++
    setFeed(f => [...f, { ...m, id, at: clockRef.current }])
    if ((m.role === 'agent' || m.role === 'ravi') && m.kind !== 'action' && !panelRef.current) {
      const [first, ...rest] = m.text.split(/(?<=\.)\s+/)
      const firstSpot = m.bullets?.find(b => typeof b !== 'string') as { spot: SpotId } | undefined
      setNudge({
        id, tone: m.tone ?? 'default',
        title: m.headline ?? (m.role === 'ravi' ? 'Ravi replied' : first),
        body: m.headline || m.role === 'ravi' ? m.text : rest.join(' ') || undefined,
        actions: m.nudgeActions ?? (m.actions ?? []).filter(a => a.primary).slice(0, 1),
        spot: firstSpot?.spot,
      })
      setUnread(u => u + 1)
    }
  }, [])
  const setPanelOpen = useCallback((open: boolean) => {
    setPanelOpenState(open); panelRef.current = open
    if (open) { setNudge(null); setUnread(0) }
  }, [])
  const dismissNudge = useCallback(() => setNudge(null), [])
  // A short note from Tera that isn't part of the investigation (used when the guide hands back).
  const greet = useCallback((title: string, body?: string) => setNudge({ id: Date.now(), tone: 'default', title, body, actions: [] }), [])
  const did = useCallback((text: string, spotId?: SpotId) => say({ role: 'agent', kind: 'action', text, spot: spotId }), [say])
  const log = useCallback((actor: AuditEntry['actor'], text: string, kind: AuditEntry['kind'] = 'note', more: { detail?: string; spot?: SpotId } = {}) => {
    setAudit(a => [...a, { id: ids.current++, at: clockRef.current, actor, text, kind, ...more }])
  }, [])

  // ------------------------------------------------------------------ spotlight
  const clearSpot = useCallback(() => {
    tourTimers.current.forEach(clearTimeout); tourTimers.current = []
    if (spotTimer.current) clearTimeout(spotTimer.current)
    setTouring(false); setSpot(null); setFocus(null)
  }, [])
  const show = useCallback((id: SpotId, opts: { hold?: number; step?: string; keep?: boolean } = {}) => {
    if (!opts.step) { tourTimers.current.forEach(clearTimeout); tourTimers.current = []; setTouring(false) }
    if (spotTimer.current) clearTimeout(spotTimer.current)
    const meta = SPOTS[id]
    if (id === 'drift' || id === 'onset-gap' || id === 'latency' || id === 'matrix' || id === 'coverage' || id.startsWith('cause') || id === 'breakdown') setView('investigation')
    setSpot({ id, note: meta.note, step: opts.step, n: performance.now() })
    setFocus(meta.focus ?? null)
    if (meta.overlay) setOverlay(meta.overlay)
    if (id.startsWith('cause-')) setFocusCause(id.replace('cause-', '') as CauseId)
    if (!opts.keep) spotTimer.current = window.setTimeout(() => { setSpot(null); setFocus(null) }, (opts.hold ?? 5200) / speedRef.current)
  }, [])

  // Walkthrough: one step at a time. Maya moves on with Next; nothing advances by itself.
  const tourSteps = useRef<SpotId[]>([])
  const tourIdx = useRef(0)
  const goStep = useCallback((i: number) => {
    const steps = tourSteps.current
    if (i < 0 || i >= steps.length) return
    tourIdx.current = i
    show(steps[i], { step: `${i + 1}/${steps.length}`, keep: true })
  }, [show])
  const tourNext = useCallback(() => {
    if (tourIdx.current >= tourSteps.current.length - 1) { setSpot(null); setFocus(null); setTouring(false); return }
    goStep(tourIdx.current + 1)
  }, [goStep])
  const tourBack = useCallback(() => goStep(tourIdx.current - 1), [goStep])
  const tour = useCallback((steps: SpotId[]) => {
    tourTimers.current.forEach(clearTimeout); tourTimers.current = []
    tourSteps.current = steps
    setTouring(true)
    did('Walked you through the findings on screen')
    tourTimers.current.push(window.setTimeout(() => goStep(0), 250 / speedRef.current))
  }, [did, goStep])

  const walkthrough = useCallback(() => {
    const v = variantRef.current
    if (flagsRef.current.round === 2) return tour(['cause-threshold', 'latency', 'recommend'])
    tour(v === 'low' ? ['coverage', 'drift', 'recommend'] : v === 'conflict' ? ['onset-gap', 'matrix', 'recommend'] : v === 'intended' ? ['onset-gap', 'cause-pipeline', 'recommend'] : ['onset-gap', 'drift', 'matrix', 'recommend'])
  }, [tour])

  const causes: Cause[] = useMemo(() => {
    const c = causesFor(variant, flags)
    if (!revealed) return c.map(x => ({ ...x, status: 'checking' as const, confidence: 0 }))
    return c
  }, [variant, flags, revealed])

  const options: RemediationOption[] = flags.round === 2 ? [RESTORE_OPTION, OPTIONS[3]] : variant === 'intended' ? [ACCEPT_OPTION, OPTIONS[0]] : OPTIONS
  const recommended: OptionId = flags.round === 2 ? 'restoreThreshold' : variant === 'intended' ? 'accept' : 'revert'
  const recommendedRef = useRef(recommended); recommendedRef.current = recommended

  // ------------------------------------------------------------------ investigation
  const startInvestigation = useCallback((v: Variant) => {
    timers.current.forEach(clearTimeout); timers.current = []
    tourTimers.current.forEach(clearTimeout); tourTimers.current = []
    ids.current = 1; clockRef.current = 0; setClock(0)
    setStage('investigating'); setView('investigation'); setRevealed(false)
    setFlags(initialFlags); setFeed([]); setAudit([]); setChosen(null); setApproved([])
    setApprovalOpen(false); setExec([]); setRecovery([]); setFocusCause(null)
    setSpot(null); setFocus(null); setOverlay(null); setTouring(false)
    setNudge(null); setUnread(0)
    setBusy('Checking 5 sources at once')
    setSources(allSources('running'))

    later(60, () => {
      log('System', 'Alert: precision 83.0%, below 85% for 6 hours on fraud-score-v4.2', 'note')
      log('Agent', 'Started investigating automatically (read-only)', 'note')
    })
    later(1400, () => {
      say({ role: 'agent', headline: 'I’m already looking into this alert',
        text: 'The fraud model has been flagging too many good transactions since early Saturday. I’m checking five sources to find out why.',
        bulletsLabel: 'Good to know', bullets: ['I can only read data. Nothing changes in production unless you approve it.', 'I’m comparing this weekend with the last normal period.'],
        nudgeActions: [] })
    })

    let maxMs = 0
    SOURCE_ORDER.forEach(id => {
      let ms = SOURCES[id].ms
      let status: SourceStatus = 'done'
      if (v === 'low' && id === 'pipelineLogs') { ms = 4200; status = 'timeout' }
      if (v === 'partial' && id === 'infraLog') { ms = 900; status = 'denied' }
      maxMs = Math.max(maxMs, ms)
      if (id === 'featureStore') later(ms * 0.85, () => {
        // An honest self-correction: the first call failed, it checked the syntax and ran it again.
        say({ role: 'agent', kind: 'action', tone: 'warn', text: 'My first feature store query used a wrong argument name. I looked up the syntax and ran it again.' })
        log('Agent', 'TD_CategoricalSummary failed (wrong argument name); checked the syntax and re-ran it', 'read', { detail: 'The first query used an argument name the function doesn’t accept. Tera looked up the syntax and ran it again; the result is the one it used.', spot: 'drift' })
      })
      later(ms, () => {
        setSources(s => ({ ...s, [id]: status }))
        log('Agent', status === 'done' ? `Read ${SOURCES[id].name}: ${SOURCES[id].result}` : status === 'timeout' ? `${SOURCES[id].name} didn’t respond within 30 s` : `${SOURCES[id].name}: no access`, 'read',
          { detail: `Asked: ${SOURCES[id].query}.`, spot: SOURCE_SPOT[id] })
        did(status === 'done' ? `Checked ${SOURCES[id].name}: ${SOURCES[id].result}` : status === 'timeout' ? `${SOURCES[id].name} didn’t respond, so it’s left out` : `No access to the ${SOURCES[id].name.toLowerCase()}, so it’s left out`,
          id === 'featureStore' ? 'drift' : undefined)
      })
    })

    later(maxMs + 500, () => { did('Lined up 4 changes against the timeline', 'onset-gap'); did('Checked 5 possible causes against every source', 'matrix') })

    later(maxMs + 900, () => {
      clockRef.current = 2; setClock(2)
      setRevealed(true); setBusy(null); setStage('findings')
      const walk = { id: 'tour', label: 'Walk me through it' }
      if (v === 'low') {
        say({ role: 'agent', tone: 'warn', headline: 'I can’t confirm the cause yet', text: 'My best guess is the pipeline update, but I’m only 46% sure. One more check would settle it.', bulletsLabel: 'Why I’m not sure', bullets: [
          { t: 'The pipeline logs didn’t respond, so I can’t see what changed at 02:00.', spot: 'coverage' },
          { t: 'Only one input changed: merchant category. That usually means an upstream data change.', spot: 'drift' },
          'The check that would settle it: pipeline logs for Sat 01:30–03:00.',
          'Was this drop expected? If someone planned it, tell me.'],
          actions: [{ id: 'retry', label: 'Check pipeline logs again', primary: true }, { id: 'expected', label: 'This was expected' }, { id: 'context', label: 'Add what I know' }],
          nudgeActions: [{ id: 'retry', label: 'Check again', primary: true }, walk] })
      } else if (v === 'conflict') {
        say({ role: 'agent', tone: 'warn', headline: 'Two causes look equally likely', text: 'The pipeline update and the weekend promotion are about equally supported, so I won’t pick one yet.', bulletsLabel: 'What tells them apart', bullets: [
          { t: 'Pipeline update (44%): merchant category went missing for 31% of transactions after 02:00.', spot: 'onset-gap' },
          { t: 'Promotion (41%): 3,900 new merchants joined on Friday, and their codes may not be recognised.', spot: 'matrix' },
          'One question decides it: are the missing categories mostly from the new merchants?',
          'Was this drop expected? If someone planned it, tell me.'],
          actions: [{ id: 'segment', label: 'Check which merchants', primary: true }, { id: 'expected', label: 'This was expected' }, { id: 'context', label: 'I know about the promotion' }],
          nudgeActions: [{ id: 'segment', label: 'Check which merchants', primary: true }, walk] })
      } else if (v === 'intended') {
        say({ role: 'agent', tone: 'ok', headline: 'This drop was planned', text: 'The 02:00 pipeline update was a planned taxonomy migration. Fraud Ops approved this dip in change CHG-3318, so I don’t recommend a fix.', bulletsLabel: 'How I know', bullets: [
          { t: 'The drop started 10 minutes after the planned update.', spot: 'onset-gap' },
          { t: 'Change CHG-3318 expects precision of 82–84% until model v4.3 ships on Wednesday. We’re at 83.0%.', spot: 'cause-pipeline' },
          'Undoing the update would reverse the migration, so I’d hold the alert instead and watch the 82% floor.'],
          actions: [{ id: 'options', label: 'See options', primary: true }, { id: 'challenge-menu', label: 'I disagree' }],
          nudgeActions: [{ ...walk, primary: true }, { id: 'options', label: 'See options' }] })
      } else {
        say({ role: 'agent', headline: 'I found the likely cause', text: v === 'partial' ? 'A data pipeline update on Saturday at 02:00 broke merchant categories. I’m 72% sure, but I couldn’t check one source.' : 'A data pipeline update on Saturday at 02:00 broke merchant categories. I’m 72% sure.', bulletsLabel: 'How I know', bullets: [
          { t: 'The drop started 10 minutes after the update.', spot: 'onset-gap' },
          { t: 'Only 1 of 42 inputs changed: merchant category. A server problem would usually affect many.', spot: 'drift' },
          { t: 'The update couldn’t recognise 14,203 merchant codes, so it marked them as missing.', spot: 'cause-pipeline' },
          { t: 'The model and its threshold haven’t changed.', spot: 'matrix' },
          ...(v === 'partial' ? [{ t: 'I couldn’t read the server change log (no access), so I haven’t ruled out the server upgrade.', spot: 'coverage' as SpotId }] : []),
          'Was this drop expected? If someone planned it, tell me before you pick a fix.'],
          card: { kind: 'trend' },
          actions: [{ id: 'options', label: 'See fix options', primary: true }, { id: 'expected', label: 'This was expected' }, { id: 'challenge-menu', label: 'I disagree' }, { id: 'context', label: 'Add what I know' }],
          nudgeActions: [{ ...walk, primary: true }, { id: 'options', label: 'See fix options' }] })
      }
      log('Agent', v === 'intended' ? 'Finding: planned change CHG-3318, 88%. No fix recommended' : v === 'low' ? 'Finding: pipeline change, 46% (unverified)' : v === 'conflict' ? 'Finding: conflicting evidence (44% / 41%)' : 'Finding: pipeline change, 72%', 'note', { spot: 'matrix' })
    })
  }, [later, log, say, did])

  useEffect(() => { startInvestigation('standard') }, [startInvestigation])

  const setVariant = (v: Variant) => { setVariantState(v); variantRef.current = v; startInvestigation(v) }
  const restart = () => { setPanelOpen(false); startInvestigation(variantRef.current) }

  // ------------------------------------------------------------------ actions
  const act = useCallback((id: string, payload?: string, approval?: { confirmed: boolean }) => {
    const v = variantRef.current
    const f = flagsRef.current
    if (id !== 'show') clearSpot()

    if (id === 'show') { show(payload as SpotId); return }
    if (id === 'tour') { setNudge(null); walkthrough(); return }
    if (id === 'open') { setPanelOpen(true); return }
    if (id === 'challenge-menu') {
      // Disagreeing from the conversation stays in the conversation: Tera asks, Maya picks.
      setPanelOpen(true)
      const others = [...causesFor(variantRef.current, flagsRef.current)].sort((a, b) => b.confidence - a.confidence).slice(1)
      say({ role: 'user', text: 'I disagree.' })
      say({ role: 'agent', text: 'Fair enough. What do you think caused it? I’ll check it again and show you what I find.',
        actions: [...others.slice(0, 3).map(c => ({ id: 'challenge-cause', payload: c.id, label: `${c.title} · ${c.confidence}%` })), { id: 'context', label: 'I know something the sources don’t' }] })
      return
    }
    if (id === 'challenge-cause') {
      const c = payload as CauseId
      if (c === 'infra') return act('challenge')
      if (c === 'promotion') return act('context')
      return act('dispute', c)
    }
    if (id === 'retry') {
      say({ role: 'user', text: 'Check the pipeline logs again.' })
      setBusy('Checking the pipeline logs again, with a longer wait')
      setSources(s => ({ ...s, pipelineLogs: 'running' }))
      later(2200, () => {
        tick(2)
        setSources(s => ({ ...s, pipelineLogs: 'done' })); setBusy(null)
        setFlags(x => ({ ...x, unblocked: true }))
        log('Agent', `Read Pipeline Logs (retry): ${SOURCES.pipelineLogs.result}`, 'read', { detail: `Asked: ${SOURCES.pipelineLogs.query}.`, spot: 'cause-pipeline' })
        did(`Checked ${SOURCES.pipelineLogs.name}: ${SOURCES.pipelineLogs.result}`, 'cause-pipeline')
        say({ role: 'agent', tone: 'ok', headline: 'The logs confirm it: I’m now 72% sure', text: 'The pipeline update at 02:00 couldn’t recognise 14,203 merchant codes. That moves me from 46% to 72% sure it’s the cause.',
          bullets: [{ t: 'See how each piece of evidence changed my confidence', spot: 'breakdown' }],
          actions: [{ id: 'options', label: 'See fix options', primary: true }, { id: 'challenge-menu', label: 'I disagree' }] })
      })
      return
    }
    if (id === 'segment') {
      say({ role: 'user', text: 'Check which merchants are affected.' })
      setBusy('Splitting the affected transactions by merchant group')
      later(2200, () => {
        tick(2); setBusy(null); setFlags(x => ({ ...x, unblocked: true }))
        log('Agent', 'Merchant check: 18% of affected transactions come from promotion merchants', 'read', { spot: 'breakdown' })
        did('Split 412k affected transactions by merchant group', 'matrix')
        say({ role: 'agent', tone: 'ok', headline: 'It’s mainly the pipeline update (72%)', text: 'Only 18% of the affected transactions come from the new promotion merchants. Most are long-standing merchants whose codes changed in the update. So the pipeline update is the main cause, and the promotion is a small factor.',
          actions: [{ id: 'options', label: 'See fix options', primary: true }, { id: 'challenge-menu', label: 'I disagree' }, { id: 'context', label: 'Add what I know' }] })
      })
      return
    }
    if (id === 'challenge') {
      if (f.challenged) return
      say({ role: 'user', text: 'I think it’s the server upgrade. Ravi upgraded the servers that night.' })
      log('Maya', 'Disagreed: suggested the server upgrade as the cause', 'decision')
      setBusy('Re-checking server speed and errors, 01:30–03:00')
      setSources(s => ({ ...s, infraLog: v === 'partial' ? 'denied' : 'running', monitoring: 'running' }))
      did('Added server response time to the timeline', 'latency')
      later(2600, () => {
        tick(3)
        setSources(s => ({ ...s, infraLog: v === 'partial' ? 'denied' : 'done', monitoring: 'done' }))
        setBusy(null)
        setFlags(x => ({ ...x, challenged: true }))
        log('Agent', 'Re-checked the server upgrade at the owner’s request', 'read', { spot: 'cause-infra' })
        if (v === 'partial') {
          say({ role: 'agent', tone: 'warn', headline: 'I can’t rule out the server upgrade', text: 'I don’t have access to the server change log, so I can’t check it directly.', bulletsLabel: 'What I could check', bullets: [
            { t: 'Server response time stayed flat (41 ms vs 40 ms normally), and errors didn’t change.', spot: 'latency' },
            { t: 'Only one input changed, which is unusual for a server problem.', spot: 'drift' },
            'It’s worth confirming with MLOps before ruling it out.'],
            actions: [{ id: 'ravi', label: 'Ask Ravi to confirm', primary: true }, { id: 'context', label: 'Add what I know' }, { id: 'options', label: 'See fix options' }] })
        } else {
          say({ role: 'agent', card: { kind: 'evidence', cause: 'infra' }, headline: 'I checked again: it doesn’t look like the server upgrade', text: 'I looked at the server’s speed and errors around the upgrade. The evidence doesn’t point to it.', bulletsLabel: 'What I looked at', bullets: [
            { t: 'A server problem would usually affect many inputs. Only merchant category changed.', spot: 'drift' },
            { t: 'The drop lines up with the pipeline update (02:00), not the server upgrade (01:45).', spot: 'onset-gap' },
            'I could still be missing something these metrics don’t show.'],
            actions: [{ id: 'options', label: 'See fix options', primary: true }, { id: 'ravi', label: 'Ask Ravi to confirm' }, { id: 'context', label: 'Add what I know' }] })
        }
      })
      return
    }
    if (id === 'dispute') {
      const c = payload as CauseId
      if (f.disputed.includes(c)) return
      say({ role: 'user', text: `I think it’s this: ${CAUSE_META[c].title.toLowerCase()}.` })
      log('Maya', `Disagreed with the ranking: suggested “${CAUSE_META[c].title}”`, 'decision')
      setBusy(`Re-checking: ${CAUSE_META[c].title.toLowerCase()}`)
      later(1800, () => {
        tick(2); setBusy(null)
        setFlags(x => ({ ...x, disputed: [...x.disputed, c] }))
        say({ role: 'agent', card: { kind: 'evidence', cause: c }, headline: 'I checked again: the evidence still points away from it', text: 'I looked at this cause again. Here is what I found. If you know something these sources don’t show, tell me and I’ll take it into account.',
          actions: [{ id: 'options', label: 'See fix options', primary: true }, { id: 'context', label: 'Add what I know' }] })
      })
      return
    }
    if (id === 'expected') {
      // Maya says the drop was planned: Tera looks for the plan before taking her word or ignoring it.
      if (f.expected) return
      setPanelOpen(true)
      say({ role: 'user', text: 'This drop was expected. The pipeline update was planned.' })
      log('Maya', 'Said the drop was expected (planned pipeline update)', 'note')
      setBusy('Looking for the change record for the 02:00 update')
      later(2000, () => {
        tick(2); setBusy(null)
        setFlags(x => ({ ...x, expected: true }))
        log('Agent', 'Read change CHG-3291 (merchant_features_daily v3.9): expects ≥99% code coverage and no precision impact', 'read', { spot: 'cause-pipeline' })
        did('Read change record CHG-3291 for the v3.9 update', 'cause-pipeline')
        say({ role: 'agent', tone: 'warn', headline: 'The update was planned, but this drop wasn’t', text: 'I found the plan for the v3.9 update (change CHG-3291). It expected at least 99% of merchant codes to map, and no change to precision. Only 69.1% mapped, so this drop is a side effect nobody signed off.',
          bullets: [{ t: 'See the update’s log', spot: 'cause-pipeline' }, 'If there’s a separate plan that accepted this drop, add it and I’ll close the incident as expected.'],
          actions: [{ id: 'options', label: 'See fix options', primary: true }, { id: 'context', label: 'Add what I know' }] })
      })
      return
    }
    if (id === 'ravi') { setFlags(x => ({ ...x, ravi: 'drafting' })); return }
    if (id === 'schedule-check') {
      setFlags(x => ({ ...x, scheduled: true }))
      log('Maya', 'Approved a repeatable check: alert if more than 5% of merchant categories are missing, every hour', 'decision')
      log('Agent', 'Created view fraud.v_merchant_category_missing, procedure ops.check_merchant_category() and an hourly schedule', 'write')
      return
    }
    if (id === 'ravi-cancel') { setFlags(x => ({ ...x, ravi: 'none' })); return }
    if (id === 'ravi-send') {
      setFlags(x => ({ ...x, ravi: 'sent' })); tick(1)
      say({ role: 'system', text: 'Sent to Ravi in #mlops-oncall, with a read-only link to this investigation.' })
      log('Maya', 'Asked Ravi (MLOps) to confirm the server changes', 'note')
      later(4200, () => {
        tick(6)
        setFlags(x => ({ ...x, ravi: 'replied' }))
        say({ role: 'ravi', text: v === 'wrong' ? 'As far as I know it was just the server image and the numpy patch. I didn’t touch the model settings.' : 'Confirmed: just the server image and the numpy patch. No changes to scoring settings. Not us 👍' })
        log('Ravi', 'Replied: no scoring setting changes in the 01:45 upgrade', 'note')
      })
      return
    }
    if (id === 'context') {
      if (f.context) return
      say({ role: 'user', text: 'For context: we ran a weekend merchant promotion, Friday evening to Sunday.' })
      log('Maya', 'Added context: weekend merchant promotion (Fri–Sun)', 'note')
      setBusy('Taking the promotion into account')
      later(1800, () => {
        tick(1); setBusy(null)
        setFlags(x => ({ ...x, context: true, unblocked: true }))
        did('Re-ranked the causes with your input', 'cause-pipeline')
        say({ role: 'agent', headline: 'Thanks. The pipeline update is still the main cause (78%)', text: 'I couldn’t see the promotion in any source. It explains about 1 point of the drop. The pipeline update is still the main cause, and I’m now 78% sure.', bullets: [
          { t: 'See how your input changed my confidence', spot: 'breakdown' },
          'I’ve added a follow-up to connect the business calendar, so I can see events like this next time.'],
          actions: [{ id: 'options', label: 'See fix options', primary: true }, ...(!f.challenged ? [{ id: 'challenge-menu', label: 'I disagree' }] : [])] })
        log('Agent', 'Re-ranked: pipeline update 78%, promotion 15%', 'note', { spot: 'matrix' })
        show('cause-pipeline')
      })
      return
    }
    if (id === 'options') {
      setStage('decision'); setView('decision'); setChosen(recommendedRef.current); tick(1)
      did('Tested each option on the last 56 hours of real traffic')
      if (v === 'intended') {
        say({ role: 'agent', text: 'I recommend keeping the planned change and holding this alert until Wednesday. Undoing the update would lift precision, but it would also reverse the migration Fraud Ops signed off.', card: { kind: 'options' } })
      } else if (f.round === 1) {
        say({ role: 'agent', text: 'I recommend undoing the pipeline update. It brings precision back the most today, it’s low risk, and it can be reversed in one step.', card: { kind: 'options' } })
      } else {
        say({ role: 'agent', text: 'Removing the hidden threshold setting should bring precision back to about 90.4%. The pipeline undo stays in place.' })
      }
      log('Agent', 'Tested fix options by replaying recorded traffic', 'read', { detail: 'Replayed the last 56 hours of real transactions against each fix, inside Teradata, to estimate precision and fraud caught before anything changes.' })
      return
    }
    if (id === 'approve-request') { setApprovalOpen(true); return }
    if (id === 'approve-cancel') { setApprovalOpen(false); return }
    if (id === 'approve') {
      // The gate lives here, not only in the disabled button: whatever triggers this action,
      // nothing runs unless the approval is open, confirmed, and explained when it overrides Tera.
      const opt = [...OPTIONS, RESTORE_OPTION, ACCEPT_OPTION].find(o => o.id === chosenRef.current)
      const rationale = (payload ?? '').trim()
      const overrode = opt?.id !== recommendedRef.current
      const refused = !opt || !approvalOpenRef.current ? 'no open approval request'
        : approval?.confirmed !== true ? 'the change was not confirmed'
          : overrode && rationale.length < MIN_REASON ? 'a reason is required when overriding the recommendation'
            : null
      if (!opt || refused) { log('System', `Approval refused: ${refused}. Nothing was changed.`, 'note'); return }
      setApprovalOpen(false); tick(2)
      setApproved(a => [...a, { option: opt, rationale, overrode }])
      say({ role: 'user', text: `Approved: ${opt.title}.${rationale ? ` ${rationale}` : ''}` })
      log('Maya', `Approved “${opt.title}”${overrode ? ' (not the recommended option)' : ''}${rationale ? ` · reason: ${rationale}` : ''}`, 'decision')
      if (overrode) say({ role: 'agent', text: 'Understood. You chose a different option from the one I recommended. I’ve saved your reason, and I’ll check whether precision recovers as expected.' })
      runExecution(opt)
      return
    }
    if (id === 'reinvestigate') {
      setBusy('Re-checking the changes I ruled out')
      setView('investigation')
      setSources(s => ({ ...s, infraLog: 'running', registry: 'running' }))
      did('Reading the scoring service’s settings from the upgrade (rev 214)')
      later(2800, () => {
        tick(4)
        setSources(s => ({ ...s, infraLog: 'done', registry: 'done' }))
        setBusy(null)
        setFlags(x => ({ ...x, reopened: true, round: 2 }))
        setStage('findings')
        log('Agent', 'Read scoring service settings rev 214: threshold override set to 0.68', 'read', { spot: 'cause-threshold' })
        say({ role: 'agent', tone: 'warn', headline: 'I found something I missed', text: 'The server upgrade at 01:45 also added a setting that lowered the decision threshold from 0.72 to 0.68.', bulletsLabel: 'What I got wrong', bullets: [
          { t: 'I assumed the threshold hadn’t changed because the model registry showed 0.72. The registry doesn’t track this kind of setting.', spot: 'cause-threshold' },
          { t: 'I checked the server’s speed and errors, but not its settings.', spot: 'latency' },
          flagsRef.current.challenged
            ? 'You were right to question the server upgrade. The pipeline update was real, but it was the smaller cause.'
            : 'The pipeline update was real, but it was the smaller cause.'],
          actions: [{ id: 'options', label: 'See fix options', primary: true }],
          nudgeActions: [{ id: 'options', label: 'See fix options', primary: true }, { id: 'tour', label: 'Walk me through it' }] })
        show('cause-threshold')
      })
      return
    }
    if (id === 'free') {
      const q = (payload ?? '').toLowerCase()
      if (/infra|server|node|upgrade|ravi|numpy/.test(q) && !f.challenged) return act('challenge')
      if (/promo|sale|campaign|festiv/.test(q) && !f.context) return act('context')
      say({ role: 'user', text: payload ?? '' })
      later(900, () => {
        if (/model|version|threshold/.test(q)) { say({ role: 'agent', text: 'The model registry shows the model unchanged since 12 Nov, with the threshold at 0.72. That’s why I ruled out a model change.', bullets: [{ t: 'Show me where that is in the evidence', spot: 'matrix' }] }); show('matrix') }
        else if (/confiden|sure|why|percent|%/.test(q)) { say({ role: 'agent', text: 'My confidence is how much of the evidence supports each cause, compared with the others. Here’s how each piece of evidence moved it.' }); show('breakdown') }
        else if (/feature|drift|psi|input/.test(q)) { say({ role: 'agent', text: 'Only 1 of the model’s 42 inputs changed: merchant category, with a drift score of 1.44.' }); show('drift') }
        else if (/when|time|onset|start/.test(q)) { say({ role: 'agent', text: 'The drop starts on Saturday at 02:10, ten minutes after the pipeline update.' }); show('onset-gap') }
        else say({ role: 'agent', text: 'I can answer questions about this investigation. In this prototype my replies are scripted, so try asking about timing, the data, the model, the server upgrade, the promotion, or how sure I am.' })
      })
      return
    }
  }, [later, log, say, did, show, clearSpot]) // eslint-disable-line react-hooks/exhaustive-deps

  const runExecution = (opt: RemediationOption) => {
    const v = variantRef.current
    const round = flagsRef.current.round
    setStage('executing')
    setRecovery([])
    const steps: ExecStep[] = opt.id === 'retrain'
      ? [{ label: 'Create a retraining job with the new merchant codes', state: 'pending' }, { label: 'Schedule validation and a side-by-side test', state: 'pending' }, { label: 'Let Fraud Operations know', state: 'pending' }]
      : opt.id === 'wait'
        ? [{ label: 'Record the decision: keep monitoring', state: 'pending' }, { label: 'Let Fraud Operations know', state: 'pending' }]
      : opt.id === 'accept'
        ? [{ label: 'Record the drop as expected, linked to CHG-3318', state: 'pending' }, { label: 'Hold this alert until Wed; alert you if precision falls below 82%', state: 'pending' }, { label: 'Let Fraud Operations know', state: 'pending' }]
        : [{ label: 'Save the current setup so it can be rolled back', state: 'pending' }, { label: opt.action, state: 'pending' }, { label: 'Check the change was applied', state: 'pending' }, { label: 'Let Fraud Operations know', state: 'pending' }]
    setExec(steps)
    steps.forEach((_, i) => {
      later(400 + i * 1100, () => setExec(s => s.map((x, j) => (j === i ? { ...x, state: 'running' } : x))))
      later(400 + i * 1100 + 900, () => {
        setExec(s => s.map((x, j) => (j === i ? { ...x, state: 'done' } : x)))
        log('Agent', `Done (approved): ${steps[i].label}`, 'write')
      })
    })
    const done = 400 + steps.length * 1100 + 300
    if (opt.id === 'retrain' || opt.id === 'wait' || opt.id === 'accept') {
      later(done, () => {
        tick(5); setStage('resolved'); setView('resolution'); log('System', opt.id === 'accept' ? 'Incident closed as expected (CHG-3318)' : 'Incident closed', 'note')
        say({ role: 'agent', text: opt.id === 'accept' ? 'Closed as expected. The alert is on hold until v4.3 ships on Wednesday, and I’ll tell you straight away if precision falls below 82%.' : opt.id === 'retrain' ? 'Retraining is scheduled. Precision will stay around 83% until the new model passes validation. I’ll keep watching and tell you if it gets worse.' : 'Closed with no change. I’ll tell you if precision falls below 82%.' })
      })
      return
    }
    const wrongPath = v === 'wrong' && round === 1 && opt.id === 'revert'
    const target = wrongPath ? 84.2 : opt.precision
    later(done, () => {
      tick(3)
      setStage('monitoring')
      did('Watching precision against my estimate')
      const pts = 14
      for (let i = 0; i < pts; i++) {
        later(i * 330, () => {
          const from = round === 2 ? 84.2 : 83
          const p = i === pts - 1 ? target : from + (target - from) * (1 - Math.exp(-i / 3)) + Math.sin(i * 1.9) * 0.18
          setRecovery(r => [...r, +p.toFixed(2)])
          if (i % 2 === 0) tick(17)
        })
      }
      later(pts * 330 + 500, () => {
        if (wrongPath) {
          setStage('reopened')
          log('Agent', 'Recovery check failed: precision 84.2%, expected 90.1%. Investigation reopened.', 'note')
          say({ role: 'agent', tone: 'bad', headline: 'The fix didn’t work as expected', text: 'Precision has stayed at 84.2% for two hours. I expected 90.1%, so my diagnosis was incomplete.', bulletsLabel: 'What I know', bullets: [
            'The undo worked: missing merchant categories are back to 0.5%.', 'So the pipeline update was a real problem, but not the whole story.', 'I’ll re-check the causes I ruled out.'],
            actions: [{ id: 'reinvestigate', label: 'Re-open the investigation', primary: true }] })
        } else {
          setStage('resolved'); setView('resolution')
          log('Agent', `Recovery confirmed: precision ${target.toFixed(1)}%`, 'note')
          log('System', 'Incident resolved · report drafted', 'note')
          say({ role: 'agent', tone: 'ok', headline: `Fixed: precision is back to ${target.toFixed(1)}%`, text: `Precision is back to ${target.toFixed(1)}%, as expected. I’ve drafted the incident report and follow-ups for you to review.` })
        }
      })
    })
  }

  // ------------------------------------------------------------------ survive a refresh
  // Whenever Tera is between steps (nothing scheduled, nothing in progress), keep a copy for this tab,
  // so a refresh lands back where you were. Mid-step, the last settled copy stands.
  useEffect(() => {
    if (busy || timers.current.length) return
    sessionStorage.setItem(SAVE_KEY, JSON.stringify({ variant, stage, view, sources, revealed, flags, feed, audit, clock, chosen, approved, exec, recovery, unread, ids: ids.current }))
  }, [variant, stage, view, sources, revealed, flags, feed, audit, clock, chosen, approved, exec, recovery, unread, busy])
  const resume = useCallback(() => {
    const raw = sessionStorage.getItem(SAVE_KEY)
    if (!raw) return false
    try {
      const d = JSON.parse(raw)
      // Drop the fresh run that started on load; the saved state replaces it.
      timers.current.forEach(clearTimeout); timers.current = []
      setBusy(null); setNudge(null)
      setVariantState(d.variant); variantRef.current = d.variant
      setStage(d.stage); setView(d.view); setSources(d.sources); setRevealed(d.revealed); setFlags(d.flags); flagsRef.current = d.flags
      setFeed(d.feed); setAudit(d.audit); setClock(d.clock); clockRef.current = d.clock
      setChosen(d.chosen); setApproved(d.approved); setExec(d.exec); setRecovery(d.recovery); setUnread(d.unread); ids.current = d.ids
      return true
    } catch { return false }
  }, [])

  return {
    variant, setVariant, speed, setSpeed, restart, resume,
    stage, view, setView, sources, revealed, flags, causes, feed, busy, audit, clock,
    options, recommended, chosen, setChosen, approvalOpen, approved, exec, recovery,
    focusCause, setFocusCause, highlight, setHighlight, act,
    panelOpen, setPanelOpen, nudge, dismissNudge, greet, unread, spot, focus, overlay, setOverlay, touring, tourNext, tourBack, clearSpot, show,
  }
}

export const SAVE_KEY = 'mm-scenario'
const SOURCE_SPOT: Record<SourceId, SpotId> = { monitoring: 'onset-gap', featureStore: 'drift', pipelineLogs: 'cause-pipeline', registry: 'cause-threshold', infraLog: 'cause-infra' }

function allSources(s: SourceStatus): Record<SourceId, SourceStatus> {
  return { monitoring: s, featureStore: s, pipelineLogs: s, registry: s, infraLog: s }
}

export type Scenario = ReturnType<typeof useScenario>

// One line on what Tera is doing, for the alert list and the incident page.
export function stageLabel(s: Scenario) {
  if (s.busy) return 'Tera is investigating…'
  // Findings say how sure Tera is, not just that it's done.
  const unsure = !s.flags.unblocked && ({ low: 'Not sure yet · one check left', conflict: 'Two causes, equally likely', partial: 'Likely cause · one source unread' } as Partial<Record<string, string>>)[s.variant]
  const findings = s.flags.round === 2 ? 'Found what it missed' : s.variant === 'intended' ? 'Planned change · no fix needed' : unsure || 'Likely cause found'
  return ({
    investigating: 'Tera is investigating…', findings, decision: 'Waiting for your decision',
    executing: 'Applying your approved fix', monitoring: 'Watching recovery', reopened: 'Fix didn’t work · reopened', resolved: 'Resolved',
  } as const)[s.stage]
}
