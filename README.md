# Investigate with AI

A prototype for the Teradata Agentic AI design challenge: an assistant that investigates an ML model incident with the data scientist who owns the model.

**Live demo:** https://model-incident-investigator.vercel.app

Agentic investigation for ML model incidents. Scenario: `fraud-score-v4.2` precision drops 91.1% → 83.0% over a weekend.

The assistant is a collaborator, not a chat window. It starts investigating before Maya opens the incident and stays out of the way until it has something to say. It lays its reasoning out on the page in three stages (**Recognize → Reason → Recommend**) and points at the evidence it is talking about. It cannot change production without her approval.

## Run locally
Needs Node 20 or newer.
```
npm install
npm run dev
```
Open http://localhost:5173. It's designed for screens 1440 px wide or more, and it also works on tablets and phones. Light theme by default. Switch to dark from the account menu (Maya, bottom of the sidebar).

| Command | What it does |
|---|---|
| `npm run dev` | Starts the dev server with hot reload |
| `npm run build` | Type-checks, then builds to `dist/` |
| `npm run preview` | Serves the production build |
| `npm run lint` | Lints with oxlint |

## Demo path (≈ 3 min)
0. **Home.** Maya signs in to Home, where alerts are listed first: the fraud model alert, with what the assistant is already doing, above two low-priority items it is watching. Recent incidents sit underneath. She opens the alert.
1. **Situation first.** The page opens on a plain-language summary: what's wrong, for how long, whether it's getting worse, and what's still safe ("Real fraud is still being caught at the normal rate"). The assistant is closed: a small launcher in the bottom-right corner shows it's working.
2. **Nudge.** When the assistant finds something, the launcher shows an unread badge and a short card. Example: "I found the likely cause", with *Walk me through it* and *See fix options*. There's no pop-up on page load.
3. **Walkthrough (opt-in, Maya sets the pace).** *Walk me through it* dims the page and lights up one piece of evidence at a time, with the assistant's note directly underneath. It moves on only when she clicks **Next** (or presses →; ← goes back, Esc ends). The steps are: the timeline zoomed to the start of the drop, the one input that changed, the ranked causes and the suggested next step.
4. **Show me.** Every point in a message has a *Show me* link that highlights the evidence on the page.
5. **Disagree on the object.** On any cause, choose *I disagree* or *I think it's this* and pick a cause. Example: the server upgrade. The assistant checks again, says why it disagrees, and marks the row "Checked again at your request".
6. **Ask Ravi to confirm.** The assistant drafts the message. Nothing is sent until Maya clicks Send.
7. **Add what I know.** Example: the weekend promotion. Causes re-rank. Each piece of evidence shows how many points it moved the confidence, and a line underneath adds them up.
8. **Fix options → Hold to approve.** Compare options and their trade-offs. Choosing an option other than the suggested one asks for a reason. Then: applying the fix, checking it's working against the estimate, resolution, the audit log and the incident report.

## The assistant: closed, nudging, open
| State | What Maya sees |
|---|---|
| Closed, working | Gradient launcher with a soft halo, and a status chip ("Checking pipeline logs…") |
| Closed, has news | Unread badge and a nudge card with one or two actions. Informational nudges dismiss themselves after 7 s. |
| Open | Docked side panel (not an overlay) with sources checked, messages, suggestions and a composer. Minimise returns it to the launcher. |

The gradient (pink → purple → blue) appears only on the assistant: the launcher, nudges, highlights and the suggested-next-step card. That way it's always clear what the AI said and what's Maya's own data.

## Trust states (Prototype pill, bottom-left)
| State | What happens |
|---|---|
| High confidence | Primary path |
| Low confidence | Pipeline logs time out. The assistant says "I can't confirm the cause yet" (46%), doesn't suggest a fix, and offers *Check again* (→ 72%). |
| Conflicting evidence | Two causes are about equally likely. The assistant asks the one question that decides it, then checks which merchants are affected. |
| Partial access | No access to the server change log. The summary says one source couldn't be checked, and "Where the assistant looked" marks it as left out. |
| Wrong diagnosis | The fix doesn't bring precision back (84.2% vs 90.1% estimated). The assistant says so, re-opens the investigation, and finds a hidden threshold setting from the server upgrade. |

## Let the assistant reason, let the platform run it
Following how Teradata builds its data-science agents, every check runs **inside Teradata** (in-database functions such as `TD_CategoricalSummary`, or plain SQL). The assistant only sees results, and every query stays visible:
- **Evidence** shows the function used, with *See the query* (the exact SQL, Copy, download as `.sql`, re-run it in VS Code or any SQL client).
- **Where the assistant looked** expands each source into the queries it ran and how long they took, and ends with "All checks ran inside Teradata. No data was extracted."
- **Honest about mistakes.** The first feature-store query uses a wrong argument; the assistant says so, looks up the syntax and runs it again (in the assistant panel and the audit log).
- **Measured vs estimated.** Estimates carry `≈` (fix options, approval sheet), with a one-line key. Recovery is labelled as measured precision against the estimate.
- **Make it a standing check.** On the outcome, the assistant offers to turn the key check into an hourly scheduled one (Review SQL, Approve). Nothing is created until Maya approves, and the approval is logged.
- **Report** adds *Download SQL*: every query behind the findings, in order.

## Layout and charts
- **App shell.** The sidebar only navigates (Home, Incidents, Models, Monitoring); theme and settings live in the account menu. The top bar holds only breadcrumbs (workspace › Incidents › INC-2041); incident actions (time zone, read-only access, audit log) sit in the incident's own header, next to its tabs.
- **One home per fact.** Each number appears once: the headline numbers live in the situation card at the top, the evidence and the confidence maths live in the cause list, and the source list says only what was read. No decorative outlines; status badges are soft fills.
- **Responsive.** Grids respond to the content area's own width (CSS container queries), not the window's.
  - **≥1200 px:** the assistant docks beside the work.
  - **Narrower:** it slides over the page.
  - **Sidebar:** folds to icons while the assistant is open on screens under 1600 px.
  - **Phones:** the sidebar becomes a slide-in sheet.
- **Charts are shadcn charts** (`ChartContainer`, `ChartTooltip`, `ChartTooltipContent` on Recharts 3.8, as in the shadcn chart gallery):
  - timeline: stacked area charts with gradient fills sharing one `syncId`, so a single crosshair and tooltip cover every panel; events are reference lines;
  - drift: a bar chart with the one big change highlighted and labelled;
  - recovery: an area chart with the expected band.
- **Fix options** are one comparison: one row per option, with each number sitting directly on its own bar and a tick for the level before the problem. On narrow screens the bars give way to plain numbers.
- **Charts follow one set of rules:**
  - one y-axis per chart (the timeline stacks aligned panels on a shared time axis rather than using a second axis);
  - 2 px monotone lines (no overshoot);
  - hairline gridlines;
  - labels in text colours, never in the series colours;
  - series colours come from `--chart-1..3`.
- **Series colours** (blue, amber, teal) are checked for colour-blind separation in both light and dark themes.

## Design system
- **shadcn/ui** (new-york-v4 registry, Radix) on Tailwind CSS v4, composed the way shadcn's own blocks are:
  - **App shell:** `Sidebar` (collapsible to icons, a sheet on phones), a `dashboard-01`-style site header with `SidebarTrigger` + `Breadcrumb`, and line `Tabs` for the views.
  - **Cards:** `CardHeader` / `CardTitle` / `CardDescription` / `CardAction`.
  - **Tables:** `Table` for the audit log.
  - **Assistant panel:** shadcn's chat primitives. `Message` + `Bubble` for what people say, `Marker` for what the assistant did, `Item` for sources and `InputGroup` for the composer.
  - **Also used:** Button, Badge, Dialog, Sheet, Popover, DropdownMenu, Tooltip, ToggleGroup, Checkbox, Avatar, Spinner.
- Inter, square-ish corners (`--radius: 0.375rem`) and Teradata blue `#3458F4` as the primary colour.
- Sheets and dialogs use a light 10% tint with a slight blur, never a black backdrop. The walkthrough is the one exception: it dims the page so the lit section is the only thing in focus.
- **Progress** through the incident (Detect → Resolve) is a thin segmented bar, labelled underneath; the current stage carries a slow sweep.
- **Theme tokens** live in `src/index.css`.
- Copy is written for a stressful moment: plain words, the impact first, no jargon in headings ("Data pipeline update broke merchant categories", not "Schema drift in feature pipeline").

## Validated vs simulated
- **Simulated:** all data, source queries, the assistant's reasoning and replies (scripted, deterministic), Ravi's reply, execution and recovery.
- **Free-text input:** keyword-routed scripted replies that highlight the relevant evidence. No LLM is called.
- **Real:**
  - the interaction model, the states and the approval gating;
  - the audit log structure;
  - keyboard and screen-reader support (hold-to-approve works with Space);
  - reduced-motion support;
  - light/dark themes and the IST/UTC toggle.

## Stack
React 19 · TypeScript · Vite · Tailwind CSS v4 · shadcn/ui · Framer Motion · lucide-react. No backend.

## Project structure
```
src/
  App.tsx                 app shell, pages, breadcrumbs, incident header, progress, situation card
  data.ts                 the scenario: metrics, events, causes, fix options
  engine.ts               the scripted assistant: stages, sources, walkthrough, audit log
  index.css               theme tokens (light and dark), chart colours, motion
  ui.tsx                  small shared pieces (Card, Pill, Button wrappers)
  components/
    Home.tsx              home (alerts first) and the incidents list
    Query.tsx             function chip and "See the query" panel (copy, .sql download)
    AgentLauncher.tsx     closed assistant: launcher, status chip, nudges
    AgentPanel.tsx        open assistant: messages, sources, composer
    Spotlight.tsx         walkthrough and "Show me" highlights
    Timeline.tsx          precision timeline with every change on one time axis
    Reasoning.tsx         what changed in the data, suggested next step
    Causes.tsx            ranked causes, evidence, where the assistant looked
    Decision.tsx          fix options, approval sheet, hold to approve
    Outcome.tsx           applying the fix, recovery, outcome, audit log, report
    charts.tsx            shadcn charts used across the views
    ui/                   shadcn/ui components (new-york-v4)
```
