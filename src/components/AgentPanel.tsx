import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, Check, CheckCircle2, ChevronDown, Clock3, Eye, Lock, Mic, X, RotateCcw, Square } from 'lucide-react'
import { SOURCES, SOURCE_ORDER, fmt, type TZ } from '../data'
import { clockDate, type Msg, type Scenario } from '../engine'
import { EXPAND, AgentMark, Button, SourceIcon, cx } from '../ui'
import { Message, MessageAvatar, MessageContent, MessageGroup, MessageHeader } from '@/components/ui/message'
import { Bubble, BubbleContent } from '@/components/ui/bubble'
import { Marker, MarkerContent, MarkerIcon } from '@/components/ui/marker'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from '@/components/ui/input-group'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item'
import { ChatCard } from './ChatCards'
import { AccessMenu } from './Access'
import { Spinner } from '@/components/ui/spinner'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'

// Terra's side panel, built from shadcn's chat primitives:
// Message + Bubble for what people say, Marker for what Terra did.
export function AgentPanel({ s, tz }: { s: Scenario; tz: TZ }) {
  const scroller = useRef<HTMLDivElement>(null)
  const [planOpen, setPlanOpen] = useState(false)
  const [text, setText] = useState('')
  // Resting state: a welcome until Maya engages; the investigation log waits behind it.
  const [welcome, setWelcome] = useState(true)
  const engaged = s.feed.some(m => m.role === 'user') || s.touring || s.approvalOpen
  useEffect(() => { if (engaged) setWelcome(false) }, [engaged])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [s.feed.length, s.busy, s.panelOpen])

  useEffect(() => { if (s.stage !== 'investigating') setPlanOpen(false) }, [s.stage])

  const doneCount = SOURCE_ORDER.filter(id => s.sources[id] !== 'running' && s.sources[id] !== 'queued').length
  const lastActions = [...s.feed].reverse().find(m => m.role === 'agent' && m.kind !== 'action')?.id
  const liveIds = s.feed.find(m => m.id === lastActions)?.actions?.map(a => a.id) ?? []
  const chips = suggestions(s).filter(c => !liveIds.includes(c.id))
  const voice = useVoice(t => setText(t))
  const send = () => { if (text.trim() && !s.busy) { setWelcome(false); s.act('free', text.trim()); setText('') } }

  return (
    <aside className="flex h-full min-h-0 flex-col border-l bg-background" aria-label="Terra, investigation agent">
      <header className="relative flex h-12 shrink-0 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2.5">
          <AgentMark size={24} active={!!s.busy} />
          <div className="leading-tight">
            <div className="text-sm font-semibold">Terra</div><div className="text-[12px] text-muted-foreground">Investigation agent</div>
          </div>
        </div>
        <span className="flex items-center"><AccessMenu />
        <Button size="sm" variant="ghost" className="size-8 p-0" onClick={() => s.setPanelOpen(false)} aria-label="Close Terra" title="Close"><X /></Button></span>
      </header>

      {welcome ? <Welcome s={s} onStart={() => setWelcome(false)} /> : <>
      {/* what it is checking */}
      <div className="shrink-0 border-b">
        <button onClick={() => setPlanOpen(o => !o)} className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-muted/50" aria-expanded={planOpen}>
          <span className="text-xs font-medium text-muted-foreground">Sources checked · {doneCount} of 5</span>
          <ChevronDown className={cx('size-4 text-muted-foreground transition-transform', planOpen && 'rotate-180')} />
        </button>
        <AnimatePresence initial={false}>
          {planOpen && (
            <motion.div {...EXPAND} className="overflow-hidden">
              <ItemGroup className="gap-0.5 px-2 pb-2">
                {SOURCE_ORDER.map(id => {
                  const st = s.sources[id]
                  return (
                    <Item key={id} size="sm" className="relative gap-2.5 overflow-hidden px-2 py-1.5">
                      {st === 'running' && <div className="shimmer absolute inset-0" />}
                      <ItemMedia className="relative text-muted-foreground"><SourceIcon id={id} size={14} /></ItemMedia>
                      <ItemContent className="relative min-w-0 gap-0">
                        <ItemTitle className="text-xs">{SOURCES[id].name}</ItemTitle>
                        <ItemDescription className="truncate text-[12px]" title={SOURCES[id].query}>{SOURCES[id].query}</ItemDescription>
                      </ItemContent>
                      <ItemActions className="relative">
                        {st === 'running' && <Spinner className="size-3.5 text-agent" />}
                        {st === 'done' && <CheckCircle2 className="size-3.5 text-ok" />}
                        {st === 'timeout' && <Clock3 className="size-3.5 text-warn" />}
                        {st === 'denied' && <Lock className="size-3.5 text-warn" />}
                      </ItemActions>
                    </Item>
                  )
                })}
              </ItemGroup>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* conversation and activity */}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-5" aria-live="polite">
        <MessageGroup className="gap-5">
          {s.feed.map(m => <FeedItem key={m.id} m={m} tz={tz} s={s} live={m.id === lastActions} />)}
          {s.busy && (
            <Marker className="text-xs">
              <MarkerIcon><Spinner className="size-3.5 text-agent" /></MarkerIcon>
              <MarkerContent className="relative overflow-hidden rounded-sm"><span className="shimmer absolute inset-0" /><span className="relative">{s.busy}…</span></MarkerContent>
            </Marker>
          )}
        </MessageGroup>
      </div>

      </>}

      {/* composer */}
      <div className="shrink-0 border-t p-3">
        {!welcome && chips.length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {chips.map(c => (
              <Button key={c.id} size="sm" variant="secondary" onClick={() => s.act(c.id)} disabled={!!s.busy} className="h-7 rounded-full px-3 text-xs font-normal">
                {c.label}
              </Button>
            ))}
          </div>
        )}
        <InputGroup>
          <InputGroupTextarea value={text} onChange={e => setText(e.target.value)} rows={1} placeholder="Ask a question or tell it what you know…" aria-label="Message Terra"
            className="max-h-32 min-h-10 text-sm"
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} />
          <InputGroupAddon align="block-end" className="justify-between">
            {voice.on
              ? <span className="flex items-center gap-1.5 text-[12px] font-medium text-bad" aria-live="polite"><span className="voice-bars flex h-3 items-center gap-[2px]"><span /><span /><span /><span /></span>Listening… tap the mic to stop</span>
              : <span />}
            <span className="flex items-center gap-1">
            <InputGroupButton size="icon-xs" variant={voice.on ? 'destructive' : 'ghost'} className={cx('rounded-md', voice.on && 'mic-live')}
              aria-label={voice.on ? 'Stop speaking' : 'Speak instead of typing'} aria-pressed={voice.on}
              title={voice.ok ? undefined : 'Voice input isn’t supported in this browser'} disabled={!voice.ok || !!s.busy} onClick={voice.toggle}>
              {voice.on ? <Square className="fill-current" /> : <Mic />}
            </InputGroupButton>
            <InputGroupButton size="icon-xs" variant="default" className="rounded-md" aria-label="Send" disabled={!text.trim() || !!s.busy} onClick={() => { voice.stop(); send() }}><ArrowUp /></InputGroupButton>
            </span>
          </InputGroupAddon>
        </InputGroup>
      </div>
    </aside>
  )
}

function Welcome({ s, onStart }: { s: Scenario; onStart: () => void }) {
  const found = s.revealed
  const ask = (q: string) => { onStart(); s.act('free', q) }
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-10">
      <div className="flex flex-col items-center text-center">
        <AgentMark size={44} active={!!s.busy} />
        <h2 className="mt-5 text-[20px] font-semibold tracking-tight">Hi Maya, I’m Terra</h2>
        <p className="mt-2 max-w-[300px] text-[14px] leading-relaxed text-muted-foreground">I watch your models, investigate problems inside Teradata and suggest fixes. I only read data until you approve a change.</p>
      </div>

      <div className="mt-8 rounded-lg border p-4">
        <p className="text-[12.5px] font-medium text-muted-foreground">INC-2041 · fraud-score-v4.2</p>
        <p className="mt-1.5 text-[14px] leading-relaxed text-foreground">
          {found
            ? <>I looked into the precision drop and found the likely cause: a data pipeline update on Saturday at 02:00. I’m 72% sure. Want me to walk you through it?</>
            : <>Precision on the fraud model dropped this weekend, so I started looking into it. Want to follow along while I check?</>}
        </p>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {found
            ? <><Button size="sm" variant="primary" onClick={() => { onStart(); s.act('tour') }}>Walk me through it</Button><Button size="sm" onClick={onStart}>See the investigation</Button></>
            : <Button size="sm" variant="primary" onClick={onStart}>Follow along</Button>}
        </div>
      </div>

      <p className="mt-8 text-[12.5px] font-medium text-muted-foreground">Or ask me</p>
      <div className="mt-2 flex flex-col gap-1.5">
        {['What changed in my models overnight?', 'How is the credit-limit-v3 training going?', 'Summarise this week’s model health'].map(q => (
          <button key={q} onClick={() => ask(q)} disabled={!!s.busy}
            className="rounded-md border px-3 py-2 text-left text-[13.5px] text-ink2 transition hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50">{q}</button>
        ))}
      </div>
    </div>
  )
}

function FeedItem({ m, tz, s, live }: { m: Msg; tz: TZ; s: Scenario; live: boolean }) {
  const time = fmt(clockDate(m.at), tz, false)

  // What Terra did: a quiet step line, not a message.
  if (m.kind === 'action') {
    return (
      <motion.div initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }}>
        <Marker className="items-start text-xs">
          <MarkerIcon className={cx('mt-px grid size-4 place-items-center rounded-full', m.tone === 'warn' ? 'bg-warn-soft' : 'bg-muted')}>
            {m.tone === 'warn' ? <RotateCcw className="size-2.5 text-warn" aria-label="Corrected" /> : <Check className="size-2.5 text-muted-foreground" />}
          </MarkerIcon>
          <MarkerContent className="flex-1 leading-snug">{m.text}</MarkerContent>
          {m.spot && <button onClick={() => s.act('show', m.spot)} className="flex shrink-0 items-center gap-1 text-[12px] font-medium text-primary hover:underline"><Eye className="size-3" />Show</button>}
          <span className="shrink-0 font-mono text-[12px] text-faint">{time}</span>
        </Marker>
      </motion.div>
    )
  }

  if (m.role === 'system') {
    return <Marker variant="separator" className="text-xs"><MarkerContent>{m.text} · {time}</MarkerContent></Marker>
  }

  if (m.role === 'user') {
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        <Message align="end">
          <MessageContent>
            <Bubble variant="tinted" align="end"><BubbleContent className="text-[14px]">{m.text}</BubbleContent></Bubble>
            <div className="px-1 text-right text-[12px] text-muted-foreground">You · {time}</div>
          </MessageContent>
        </Message>
      </motion.div>
    )
  }

  const isRavi = m.role === 'ravi'
  const tone = m.tone ?? 'default'
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
      <Message>
        <MessageAvatar className="min-w-0 self-start bg-transparent">
          {isRavi
            ? <Avatar className="size-6"><AvatarFallback className="text-[11px] font-semibold">RM</AvatarFallback></Avatar>
            : <AgentMark size={24} />}
        </MessageAvatar>
        <MessageContent className="gap-2">
          <MessageHeader className="px-0">{isRavi ? 'Ravi Menon · MLOps' : 'Terra'} · {time}</MessageHeader>
          <Bubble variant={isRavi ? 'muted' : 'outline'} className="max-w-full">
            <BubbleContent className={cx('w-full rounded-lg px-3.5 py-3 text-[14px] shadow-xs',
              tone === 'warn' && 'border-l-2 border-l-warn', tone === 'bad' && 'border-l-2 border-l-bad', tone === 'ok' && 'border-l-2 border-l-ok')}>
              {m.headline && <div className="mb-1 font-semibold text-foreground">{m.headline}</div>}
              <p className={cx(m.headline ? 'text-ink2' : 'text-foreground')}>{m.text}</p>
              {m.bullets && (
                <div className="mt-3 border-t pt-2.5">
                  {m.bulletsLabel && <div className="mb-1.5 text-xs font-medium text-muted-foreground">{m.bulletsLabel}</div>}
                  <ul className="space-y-2">
                    {m.bullets.map((b, i) => typeof b === 'string'
                      ? <li key={i} className="flex gap-2 text-[13.5px] text-ink2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" />{b}</li>
                      : <li key={i}>
                          <button onClick={() => s.act('show', b.spot)} className="group/b flex w-full gap-2 text-left text-[13.5px] text-ink2 transition hover:text-foreground">
                            <span className="mt-[7px] size-1 shrink-0 rounded-full bg-agent" />
                            <span className="flex-1">{b.t} <span className="whitespace-nowrap text-[12.5px] font-medium text-primary group-hover/b:underline"><Eye className="mb-px inline size-3" /> Show me</span></span>
                          </button>
                        </li>)}
                  </ul>
                </div>
              )}
            </BubbleContent>
          </Bubble>
          {m.card && <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.3 }}><ChatCard card={m.card} s={s} /></motion.div>}
          {m.actions && live && !s.busy && (
            <div className="flex flex-wrap gap-1.5">
              {m.actions.map(a => <Button key={a.id + (a.payload ?? '')} size="sm" variant={a.primary ? 'primary' : 'secondary'} className="h-8 text-xs" onClick={() => s.act(a.id, a.payload)}>{a.label}</Button>)}
            </div>
          )}
        </MessageContent>
      </Message>
    </motion.div>
  )
}

function suggestions(s: Scenario) {
  if (s.stage !== 'findings' || s.busy) return []
  const out: { id: string; label: string }[] = []
  out.push({ id: 'tour', label: 'Walk me through it' })
  if (!s.flags.challenged && !s.flags.reopened) out.push({ id: 'challenge', label: 'I think it’s the server upgrade' })
  if (!s.flags.context && !s.flags.reopened) out.push({ id: 'context', label: 'There was a weekend promotion' })
  if (s.flags.challenged && s.flags.ravi === 'none') out.push({ id: 'ravi', label: 'Ask Ravi to confirm' })
  return out
}

// Voice input with the browser's speech recognition. Words appear in the box as Maya speaks;
// she can still edit them before sending. Nothing is sent automatically.
type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null }
function useVoice(onText: (t: string) => void) {
  const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }
  const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition
  const [on, setOn] = useState(false)
  const rec = useRef<Rec | null>(null)
  const stop = () => { rec.current?.stop(); setOn(false) }
  const toggle = () => {
    if (on) return stop()
    if (!Ctor) return
    const r = new Ctor()
    r.lang = 'en-IN'; r.interimResults = true; r.continuous = true
    r.onresult = e => onText(Array.from(e.results).map(x => x[0].transcript).join(' '))
    r.onend = () => setOn(false)
    rec.current = r; r.start(); setOn(true)
  }
  useEffect(() => () => rec.current?.stop(), [])
  return { ok: !!Ctor, on, toggle, stop }
}
