import { useState } from 'react'
import { Archive, ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock, Forward, Grip, Inbox, Info, Menu, MoreVertical, Pencil, Plus, Reply, RotateCw, Search, Send, Settings, SlidersHorizontal, Star, Tag, Trash2, File, Users } from 'lucide-react'
import { PlatformMark, cx } from '../ui'

// ------------------------------------------------------------------ where the story starts: Maya's inbox on Monday morning
// Maya's Gmail. The alert email is the entry point; its button opens the incident.
function GmailLogo() {
  return (
    <svg viewBox="0 0 48 36" width="30" height="23" aria-hidden>
      <path fill="#4285F4" d="M3 36h8V16.6L0 8.6V33c0 1.7 1.3 3 3 3z" />
      <path fill="#34A853" d="M37 36h8c1.7 0 3-1.3 3-3V8.6l-11 8z" />
      <path fill="#FBBC04" d="M37 2.6v14l11-8V4.6c0-4-4.5-6.2-7.7-3.8z" />
      <path fill="#EA4335" d="M11 16.6v-14l13 9.8 13-9.8v14l-13 9.8z" />
      <path fill="#C5221F" d="M0 4.6v4l11 8v-14L7.7.8C4.5-1.6 0 .6 0 4.6z" />
    </svg>
  )
}
type Msg = { id: string; from: string; subject: string; snippet: string; time: string; unread?: boolean; label?: string; alert?: boolean }
const MSGS: Msg[] = [
  { id: 'alert', from: 'Model monitoring', subject: 'INC-2041 · fraud-score-v4.2 precision dropped to 83.0%', snippet: 'High impact. Precision fell below 85% and is still falling short. Tera has started investigating…', time: '08:31', unread: true, label: 'fraud-alerts', alert: true },
  { id: 'ops', from: 'Priya Shah (Fraud Ops)', subject: 'False positives way up since the weekend', snippet: 'False alerts in our review queue have doubled since Saturday. Is something wrong with the model?', time: '08:12', unread: true },
  { id: 'cal', from: 'Calendar', subject: 'Updated: Model review moved to 11:00', snippet: 'Model review · Mon 11:00–11:30 · Room 4B', time: '07:50' },
  { id: 'ravi', from: 'Ravi Menon', subject: 'Re: merchant_features_daily v3.9 rollout', snippet: 'Rolled out Saturday 02:00 with the new taxonomy provider. Shout if anything looks off.', time: 'Sat' },
  { id: 'exp', from: 'Experiment tracker', subject: 'churn-v8 sweep finished: 24 runs', snippet: 'Best run: auc 0.874 (lr 0.05, depth 8). Compare runs in the tracker.', time: 'Sun' },
  { id: 'news', from: 'Data platform team', subject: 'Teradata Vantage maintenance window, Wed 22:00', snippet: 'Read-only access stays up during the window. Writes pause for about 20 minutes.', time: 'Fri' },
  { id: 'gh', from: 'GitHub', subject: '[fraud-model] Review requested: add merchant_age_days feature (#412)', snippet: 'arjun-rao requested your review on this pull request.', time: 'Fri' },
  { id: 'jira', from: 'Jira', subject: '[MLP-318] Back-test credit-limit-v3 on Q3 data', snippet: 'Ravi Menon assigned this issue to you. Priority: Medium.', time: 'Thu' },
  { id: 'arjun', from: 'Arjun Rao', subject: 'Notebook for the churn feature review', snippet: 'Shared the notebook ahead of Thursday. The SHAP section is still rough.', time: 'Thu' },
  { id: 'people', from: 'People team', subject: 'Reminder: submit your December timesheet', snippet: 'Timesheets close on Friday at 18:00.', time: 'Dec 3' },
  { id: 'talks', from: 'Tech talks', subject: 'This week: evaluating LLM agents in production', snippet: 'Join us Wednesday at 16:00 in the auditorium or online.', time: 'Dec 2' },
]

export function MailScreen({ onOpenIncident, openLabel = 'Open incident' }: { onOpenIncident: () => void; openLabel?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const [read, setRead] = useState<string[]>([])
  const msg = MSGS.find(m => m.id === open)
  const unread = MSGS.filter(m => m.unread && !read.includes(m.id)).length
  const openMsg = (id: string) => { setOpen(id); setRead(r => [...r, id]) }
  const nav = [
    { icon: Inbox, label: 'Inbox', count: unread, on: true },
    { icon: Star, label: 'Starred' }, { icon: Clock, label: 'Snoozed' }, { icon: Send, label: 'Sent' }, { icon: File, label: 'Drafts', count: 1 },
  ]
  const iconBtn = 'grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5'

  const tabs = [
    { icon: Inbox, label: 'Primary', on: true },
    { icon: Tag, label: 'Promotions', chip: '2 new', tone: 'bg-[#188038]' },
    { icon: Users, label: 'Social' },
    { icon: Info, label: 'Updates', chip: '5 new', tone: 'bg-[#e8710a]' },
  ]

  return (
    <div className="flex h-svh w-full flex-col overflow-hidden bg-[#f6f8fc] text-foreground dark:bg-sidebar">
      {/* top bar */}
      <header className="flex h-16 min-w-0 shrink-0 items-center gap-1 px-2 sm:gap-2 sm:px-3">
        <button className={iconBtn} aria-label="Main menu"><Menu className="size-5" /></button>
        <div className="flex shrink-0 items-center gap-2.5 pl-1 md:w-[204px]"><GmailLogo /><span className="hidden text-[22px] text-ink2 sm:inline">Gmail</span></div>
        <label className="flex h-11 max-w-[720px] min-w-0 flex-1 items-center gap-3 rounded-full sm:h-12 bg-[#e9eef6] px-4 text-muted-foreground dark:bg-foreground/[0.06]">
          <Search className="size-5" /><input className="w-full min-w-0 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground" placeholder="Search mail" aria-label="Search mail" />
          <SlidersHorizontal className="hidden size-5 shrink-0 sm:block" aria-label="Show search options" />
        </label>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <span className="hidden items-center gap-1 lg:flex">
            <button className={iconBtn} aria-label="Support"><CircleHelp className="size-5" /></button>
            <button className={iconBtn} aria-label="Settings"><Settings className="size-5" /></button>
            <button className={iconBtn} aria-label="Apps"><Grip className="size-5" /></button>
          </span>
          <span className="ml-1 grid size-8 place-items-center rounded-full bg-primary text-[14px] font-medium text-primary-foreground" aria-label="Maya">M</span>
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1">
        {/* left rail */}
        <nav aria-label="Mailboxes" className="hidden w-[256px] shrink-0 flex-col overflow-y-auto pr-4 md:flex">
          <button className="mt-1 mb-4 ml-2 flex h-14 w-fit items-center gap-3 rounded-2xl bg-[#c2e7ff] pr-6 pl-4 text-[14px] font-medium text-[#001d35] transition-shadow hover:shadow-md dark:bg-primary/25 dark:text-foreground">
            <Pencil className="size-6" />Compose
          </button>
          {nav.map(n => (
            <a key={n.label} href="#" onClick={e => e.preventDefault()} aria-current={n.on ? 'page' : undefined}
              className={cx('flex h-8 items-center gap-[18px] rounded-r-full pr-3 pl-[26px] text-[14px]', n.on ? 'bg-[#d3e3fd] font-bold text-[#001d35] dark:bg-primary/25 dark:text-foreground' : 'text-ink2 hover:bg-foreground/5')}>
              <n.icon className="size-5" /><span className="flex-1">{n.label}</span>{!!n.count && <span className={cx('text-[12px]', n.on && 'font-bold')}>{n.count}</span>}
            </a>
          ))}
          <a href="#" onClick={e => e.preventDefault()} className="flex h-8 items-center gap-[18px] rounded-r-full pl-[26px] text-[14px] text-ink2 hover:bg-foreground/5"><ChevronDown className="size-5" />More</a>
          <div className="mt-4 mb-1 flex items-center justify-between pr-2 pl-[26px] text-[16px] font-medium text-foreground">Labels<Plus className="size-5 text-ink2" /></div>
          {['fraud-alerts', 'ml-team'].map(l => (
            <a key={l} href="#" onClick={e => e.preventDefault()} className="flex h-8 items-center gap-[18px] rounded-r-full pl-[26px] text-[14px] text-ink2 hover:bg-foreground/5"><Tag className="size-5" />{l}</a>
          ))}
        </nav>

        {/* main */}
        <main className="mx-2 mb-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-background sm:mx-4 sm:mb-4 md:ml-0">
          {!msg ? (
            <>
              <div className="flex h-12 shrink-0 items-center gap-1 px-4 text-muted-foreground">
                <span className="flex items-center gap-0.5 rounded px-1 py-1 hover:bg-foreground/5"><input type="checkbox" aria-label="Select" className="size-4 accent-primary" /><ChevronDown className="size-3" /></span>
                <button className={iconBtn} aria-label="Refresh"><RotateCw className="size-4" /></button>
                <button className={iconBtn} aria-label="More"><MoreVertical className="size-4" /></button>
                <span className="ml-auto text-[12px]">1–{MSGS.length} of {MSGS.length}</span>
                <button className={cx(iconBtn, 'opacity-40')} aria-label="Newer" disabled><ChevronLeft className="size-4" /></button>
                <button className={cx(iconBtn, 'opacity-40')} aria-label="Older" disabled><ChevronRight className="size-4" /></button>
              </div>
              <div role="tablist" aria-label="Inbox categories" className="hidden h-14 shrink-0 border-b md:flex">
                {tabs.map(t => (
                  <button key={t.label} role="tab" aria-selected={!!t.on}
                    className={cx('relative flex max-w-[250px] min-w-0 flex-1 items-center gap-4 px-4 text-[14px]', t.on ? 'font-medium text-[#0b57d0] dark:text-primary' : 'text-ink2 hover:bg-foreground/5')}>
                    <t.icon className="size-5 shrink-0" /><span className="truncate">{t.label}</span>
                    {t.chip && <span className={cx('hidden shrink-0 rounded-full px-1.5 text-[11px] font-medium text-white xl:inline', t.tone)}>{t.chip}</span>}
                    {t.on && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-[#0b57d0] dark:bg-primary" />}
                  </button>
                ))}
              </div>
              <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Primary">
                {MSGS.map(m => {
                  const isUnread = m.unread && !read.includes(m.id)
                  return (
                    <li key={m.id}>
                      <button onClick={() => openMsg(m.id)} data-tour={m.alert ? 'mail-alert' : undefined}
                        className={cx('group relative flex w-full items-start gap-3 border-b border-[#eceff1] px-4 py-2.5 text-left text-[14px] hover:z-10 hover:shadow-[inset_1px_0_0_#dadce0,inset_-1px_0_0_#dadce0,0_1px_2px_0_rgb(60_64_67/0.3),0_1px_3px_1px_rgb(60_64_67/0.15)] md:h-10 md:items-center md:py-0 md:pr-4 md:pl-3 dark:border-border',
                          isUnread ? 'bg-background' : 'bg-[#f2f6fc] dark:bg-muted/40')}>
                        <span className="hidden size-4 shrink-0 rounded-[3px] border-2 border-muted-foreground/50 md:block" aria-hidden />
                        <Star className="hidden size-[18px] shrink-0 text-muted-foreground/60 md:block" />
                        <span className="min-w-0 flex-1 md:flex md:items-center md:gap-3">
                          <span className="flex items-baseline justify-between gap-3 md:w-[180px] md:shrink-0">
                            <span className={cx('truncate', isUnread ? 'font-bold text-foreground' : 'text-ink2')}>{m.from}</span>
                            <span className={cx('shrink-0 text-[12px] md:hidden', isUnread ? 'font-bold text-foreground' : 'text-muted-foreground')}>{m.time}</span>
                          </span>
                          <span className="block min-w-0 md:flex md:flex-1 md:items-center md:gap-1.5">
                            {m.label && <span className="hidden shrink-0 rounded bg-[#dde3ea] px-1.5 text-[12px] text-ink2 md:inline dark:bg-muted">{m.label}</span>}
                            <span className={cx('block truncate md:max-w-[75%] md:shrink-0', isUnread ? 'font-bold text-foreground' : 'text-ink2')}>{m.subject}</span>
                            <span className="block min-w-0 truncate text-muted-foreground"><span className="hidden md:inline">- </span>{m.snippet}</span>
                          </span>
                        </span>
                        <span className={cx('hidden w-14 shrink-0 text-right text-[12px] md:block', isUnread ? 'font-bold text-foreground' : 'text-muted-foreground')}>{m.time}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <>
              <div className="flex h-12 shrink-0 items-center gap-1 px-2 text-muted-foreground">
                <button className={iconBtn} onClick={() => setOpen(null)} aria-label="Back to Inbox"><ArrowLeft className="size-5" /></button>
                <button className={iconBtn} aria-label="Archive"><Archive className="size-[18px]" /></button>
                <button className={iconBtn} aria-label="Delete"><Trash2 className="size-[18px]" /></button>
                <button className={iconBtn} aria-label="Snooze"><Clock className="size-[18px]" /></button>
              </div>
              <article className="min-h-0 flex-1 overflow-y-auto px-3 pb-10 sm:px-6">
                <h1 className="flex flex-wrap items-center gap-3 text-[18px] text-foreground sm:pl-14 sm:text-[22px]">
                  {msg.subject}
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[12px] text-ink2">Inbox</span>
                </h1>
                <div className="mt-5 flex items-start gap-3 sm:gap-4">
                  {msg.alert ? <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted"><PlatformMark size={26} /></span> : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ink2 text-[16px] font-medium text-white">{msg.from[0]}</span>}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-[14px] font-semibold text-foreground">{msg.from}</span>
                      <span className="hidden text-[12px] text-muted-foreground sm:inline">&lt;{msg.alert ? 'alerts@monitoring.bank.internal' : 'colleague@bank.internal'}&gt;</span>
                      <span className="ml-auto flex items-center gap-1 text-[12px] text-muted-foreground">Mon {msg.time.includes(':') ? msg.time : '09:02'}<button className="grid size-8 place-items-center rounded-full hover:bg-foreground/5" aria-label="Star"><Star className="size-4" /></button><button className="grid size-8 place-items-center rounded-full hover:bg-foreground/5" aria-label="Reply"><Reply className="size-4" /></button><button className="grid size-8 place-items-center rounded-full hover:bg-foreground/5" aria-label="More"><MoreVertical className="size-4" /></button></span>
                    </div>
                    <div className="text-[12px] text-muted-foreground">to me</div>

                    {msg.alert ? <AlertBody onOpen={onOpenIncident} label={openLabel} /> : <p className="mt-6 max-w-[640px] text-[14px] leading-relaxed text-foreground">{msg.snippet}</p>}

                    <div className="mt-8 flex gap-3">
                      <button className="flex h-9 items-center gap-2 rounded-full border px-5 text-[14px] font-medium text-ink2 hover:bg-muted/60"><Reply className="size-4" />Reply</button>
                      <button className="flex h-9 items-center gap-2 rounded-full border px-5 text-[14px] font-medium text-ink2 hover:bg-muted/60"><Forward className="size-4" />Forward</button>
                    </div>
                  </div>
                </div>
              </article>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

// The alert itself, laid out like a real notification email: a quiet grey frame,
// the sender's logo, the facts, one button, and the small print underneath.
function AlertBody({ onOpen, label }: { onOpen: () => void; label: string }) {
  const rows: [string, string, string][] = [
    ['Precision', '83.0%', 'was 91.1% · alert below 85%'],
    ['Extra false alerts', '~1,900 a day', 'more than double the usual'],
    ['Fraud caught', '78.4%', 'unchanged (early estimate)'],
    ['Started', 'Sat 02:10 IST', 'about 55 hours ago'],
  ]
  return (
    <div className="mt-6 -ml-[52px] rounded-md bg-muted/60 px-3 py-6 sm:ml-0 sm:px-10 sm:py-10">
      <div className="mx-auto max-w-[600px]">
      <div className="mb-5 flex items-center gap-2"><PlatformMark size={24} /><span className="text-[15px] font-semibold text-foreground">Model monitoring</span></div>
      <div className="rounded-md border bg-background px-4 py-5 sm:px-8 sm:py-7">
        <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium text-bad"><span className="size-1.5 rounded-full bg-bad" />High impact</span>
        <h2 className="mt-3 text-[20px] font-semibold tracking-tight text-foreground">Fraud model precision dropped</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-ink2">Hi Maya, <strong className="font-medium text-foreground">fraud-score-v4.2</strong> (Card fraud · Production) is flagging too many good transactions as fraud. Real fraud is still caught at the normal rate.</p>
        <table className="mt-5 w-full text-[14px]">
          <tbody>
            {rows.map(([k, v, sub]) => (
              <tr key={k} className="border-t">
                <td className="py-2.5 pr-4 text-muted-foreground">{k}</td>
                <td className="py-2.5 text-right"><span className={cx('font-semibold tabular-nums', k === 'Precision' ? 'text-bad' : 'text-foreground')}>{v}</span><div className="text-[12px] text-muted-foreground">{sub}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-5 text-[14px] leading-relaxed text-ink2">Tera, the investigation agent, has started looking into it. It only reads data; nothing changes in production without your approval.</p>
        <button onClick={onOpen} data-tour="open-incident" className="mt-6 h-10 rounded-md bg-primary px-6 text-[14px] font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">{label}</button>
      </div>
      <p className="mt-5 text-center text-[12px] leading-relaxed text-muted-foreground">
        You’re getting this because you own fraud-score-v4.2.<br />Alert rule: precision below 85% for 30 minutes · <span className="underline">Notification settings</span>
      </p>
      </div>
    </div>
  )
}
