<div align="center">

# Tera: an incident agent for Teradata

**An AI agent that investigates ML model incidents, explains the cause with evidence, and makes no production change without the owner's approval.**

Agentic AI Design Challenge · Teradata · Designed by Abhay Singh · December 2026

**[Open the live prototype →](https://model-incident-investigator.vercel.app)**

<img src="docs/images/01-chooser.png" alt="Start screen: two approaches to Tera, a monitoring console and a VS Code extension" width="900">

</div>

---

## Contents

1. [The story in one minute](#1-the-story-in-one-minute)
2. [Problem](#2-problem)
3. [Personas](#3-personas)
4. [Research plan and insights](#4-research-plan-and-insights)
5. [Concept and system context](#5-concept-and-system-context)
6. [Two approaches, one agent](#6-two-approaches-one-agent)
7. [End-to-end flow](#7-end-to-end-flow)
8. [Trust: evidence, confidence and the data model (ERD)](#8-trust-evidence-confidence-and-the-data-model-erd)
9. [Failure states](#9-failure-states)
10. [Autonomy, governance and trade-offs](#10-autonomy-governance-and-trade-offs)
11. [Screen-by-screen walkthrough](#11-screen-by-screen-walkthrough)
12. [Design system](#12-design-system)
13. [How it was built (AI process)](#13-how-it-was-built-ai-process)
14. [What is real and what is simulated](#14-what-is-real-and-what-is-simulated)
15. [Run it locally](#15-run-it-locally)
16. [Project structure](#16-project-structure)

---

## 1. The story in one minute

A bank's fraud model, `fraud-score-v4.2`, drops from **91.1% to 83.0% precision** over a weekend. Fraud Operations now reviews about **1,900 extra false alerts a day**.

Maya owns the model. Today, finding the cause takes her **about half a day and five tools**. With Tera it takes **about 8 minutes**:

1. **Tera has already started.** It has read-only access, so it begins investigating the moment the alert fires.
2. **The answer comes first.** Maya opens the incident and sees the likely cause: a data pipeline update that broke merchant categories.
3. **She challenges it.** Maya thinks it was a server upgrade. Tera tests her theory, shows it at 4%, and logs the challenge.
4. **She chooses a fix.** Every option is replayed on 56 hours of real traffic, so the costs are visible before anything changes.
5. **She approves.** Nothing touches production until she does.
6. **Tera verifies.** It checks precision after the fix against its own estimate, and reopens the case if it misses.

---

## 2. Problem

```mermaid
flowchart LR
    A["Alert 08:31<br/>precision 91% → 83%"] --> B["Monitoring<br/>when did it start?"]
    B --> C["Feature store<br/>which input moved?"]
    C --> D["Pipeline logs<br/>what ran that night?"]
    D --> E["Model registry<br/>did the model change?"]
    E --> F["Ask MLOps<br/>any server change?"]
    F --> G["A best guess<br/>about half a day later"]
    style G fill:#FDEDE4,stroke:#EA7A2F
```

**The core problem is not missing data.** The evidence is spread across five tools, combining it is manual, and nothing tells Maya how reliable her conclusion is.

### Three assumptions, and how to test each

| # | Assumption | How I would validate it | If it's wrong |
|---|---|---|---|
| A1 | Maya can judge evidence, but can't know every upstream system. | Shadow 5 model owners through a replayed incident; note where they stall. | Show less raw evidence. |
| A2 | Tera can get governed, read-only access, with checks run inside Teradata. | Walk the data flow with platform admins and the security team. | The architecture changes before the UI. |
| A3 | Maya prefers a fast, reversible fix to a slow, certain one. | Wizard-of-Oz approvals: at what confidence do owners say yes? | Raise the bar before Tera recommends anything. |

---

## 3. Personas

| Persona | Role | What they need from Tera | Where they appear |
|---|---|---|---|
| **Maya** (primary) | Data scientist, owner of `fraud-score-v4.2` | The cause, how sure Tera is, and a safe fix she approves herself. She works in a console or in VS Code. | The whole flow |
| **Ravi** | MLOps engineer | Fewer "did anything change on the servers?" pings. Asked to confirm only when it matters. | Tera drafts a message to him; nothing is sent until Maya clicks Send |
| **Fraud Operations** | Analysts reviewing flagged transactions | Fewer false alerts, sooner. | Notified in `#fraud-ops` when the fix is done |
| **Platform admin / Security** | Owns Teradata access and audit | Read-only access, no data extraction, masked IDs, a full audit trail. | Access model, audit log |
| **Tera** | The agent | Read-only access to five sources, one gated write path. | Everywhere, always labelled as the AI |

---

## 4. Research plan and insights

| Qualitative | Quantitative |
|---|---|
| Shadow model owners in replayed incidents | Time to cause, from logs |
| Think-aloud sessions across six scenarios | Override rate |
| Talk to MLOps and Fraud Ops | Calibration: is 72% right 72% of the time? |
| Wizard-of-Oz approvals | Staged rollout vs today |

**Three insights shaped the design.** Each one is labelled as evidence or hypothesis, so it's clear what research still has to confirm.

| Insight | Source | Design response |
|---|---|---|
| Most time goes into finding the cause. | **Evidence:** Shankar et al., 2022 | Tera checks all five sources at once. |
| Silent accuracy drops usually start in data. | **Evidence:** Sculley 2015, Breck 2019 | Tera checks drift and pipelines first. |
| Users trust a cause they can verify. | **Hypothesis:** Lee and See, 2004 | Evidence points, a visible sum, and "I disagree" on every cause. |

---

## 5. Concept and system context

**A read-only agent with a human approval gate.** I mapped the system before designing any screen. The map fixes what Tera can see, and the one thing it may change.

**Production today:** card transactions (about 1.2M a day) → merchant data pipeline (v3.9, live Sat 02:00) → scoring API (`fraud-score-v4.2`) → Fraud Operations, who review every flag. Transactions land in Teradata, and that is Tera's world:

```mermaid
flowchart TB
    TD["<b>Inside Teradata</b> · 5 sources<br/>Monitoring · Feature store · Pipeline logs<br/>Model registry · Server change log"]

    TERA["<b>Tera</b> · reads and reasons<br/>Plans the checks<br/>Queries, read-only<br/>Ranks causes<br/>Replays each fix<br/>Masks customer IDs"]
    MAYA["<b>Maya</b>, model owner<br/>console or VS Code"]
    CS["<b>Change service</b><br/>own identity,<br/>approved runs only"]
    PIPE["Merchant data pipeline<br/>(production)"]
    AUD[("<b>Audit log</b><br/>every read, decision, write<br/>kept 7 years")]

    TD -- "read-only<br/>summaries only" --> TERA
    TERA -- recommends --> MAYA
    MAYA -- approves --> CS
    CS == "the one write:<br/>approved fix only" ==> PIPE
    TERA -. logs .-> AUD
    MAYA -. logs .-> AUD
    CS -. logs .-> AUD

    style TD fill:#F7F8FB,stroke:#C9D1E0
    style TERA fill:#EEF1FE,stroke:#3458F4
    style MAYA fill:#FDEDE4,stroke:#EA7A2F
    style CS fill:#E7F5EC,stroke:#15803D
    style AUD fill:#F7F8FB,stroke:#9AA4B5
```

<sub>Blue: Tera (read-only). Orange: the human approval. Green: the only component that can write. **Known gap:** the business calendar is not connected, so Tera asks Maya for that context.</sub>

**How to read it:**
- **Tera reads five sources** inside Teradata. The checks run where the data lives, and only summaries come back.
- **Tera recommends and waits.** Maya approves in the console or in VS Code.
- **A separate change service** with its own identity is the only thing that can write, and only the approved fix.
- **Every read, decision and write** lands in the audit log.
- **The known gap is deliberate.** The business calendar is not connected, so Maya holds context Tera can't see. That gap drives the "conflicting evidence" state (see [section 9](#9-failure-states)).

### Tera's reasoning model: Recognize → Reason → Recommend

```mermaid
flowchart LR
    R1["<b>Recognize</b><br/>What happened, and how big is it?<br/>Timeline · what changed in the data"] --> R2["<b>Reason</b><br/>Why did it happen?<br/>Ranked causes · evidence points · confidence"] --> R3["<b>Recommend</b><br/>What should we do?<br/>Fix options replayed on real traffic"]
    style R1 fill:#EEF1FE,stroke:#3458F4
    style R2 fill:#EEF1FE,stroke:#3458F4
    style R3 fill:#EEF1FE,stroke:#3458F4
```

The incident page is laid out in these same three stages, so Maya can follow Tera's thinking from top to bottom.

---

## 6. Two approaches, one agent

The same engine, evidence and approval rules, in the tool Maya already uses. Both approaches start from the same alert email.

| | **Approach 1: Monitoring console** | **Approach 2: VS Code extension** |
|---|---|---|
| The alert opens | A console built around the incident | Maya's editor, next to the code that caused it |
| Best for | Teams who triage and review together | Data scientists who work in code |
| Trade-off | One more tool to open | Less room to compare options |

<table>
<tr>
<td width="50%"><img src="docs/images/03-console-incident.png" alt="Monitoring console: incident overview"><br/><sub><b>Approach 1.</b> The incident page in the monitoring console: the situation first, then Recognize, Reason, Recommend.</sub></td>
<td width="50%"><img src="docs/images/04-vscode-extension.png" alt="VS Code extension: Tera in the sidebar next to the pipeline config"><br/><sub><b>Approach 2.</b> Tera in VS Code: the incident and possible causes in the sidebar, next to the pipeline config that caused it.</sub></td>
</tr>
</table>

<p align="center"><img src="docs/images/02-alert-email.png" alt="The alert email Maya receives" width="420"><br/><sub>Both approaches begin here: the alert says Tera has already started, and that it only reads data.</sub></p>

---

## 7. End-to-end flow

### Primary flow: from alert to an approved fix in about 8 minutes

```mermaid
sequenceDiagram
    autonumber
    actor Maya as Maya (model owner)
    participant Tera
    participant TD as Teradata (5 sources)
    participant Ravi as Ravi (MLOps)
    participant CS as Change service
    participant Audit as Audit log

    Note over Tera,TD: Alert fires: precision 91.1% → 83.0%
    Tera->>TD: Read-only checks, run inside Teradata
    TD-->>Tera: Summaries only (no data extracted)
    Tera->>Audit: Log every query
    Tera-->>Maya: Alert email: "Tera has started"
    Maya->>Tera: Opens the incident (console or VS Code)
    Tera-->>Maya: Answer first: pipeline update broke merchant categories (72%)
    Maya->>Tera: "I disagree: I think it's the server upgrade"
    Tera->>TD: Tests her theory
    Tera-->>Maya: Server upgrade at 4%, with the queries
    Tera->>Audit: Log the challenge
    opt Maya wants a second opinion
        Tera-->>Maya: Draft message to Ravi
        Maya->>Ravi: Sends it herself
    end
    Maya->>Tera: Adds context: weekend promotion
    Tera-->>Maya: Causes re-ranked, each point of evidence shown
    Tera->>TD: Replay each fix on 56 hours of real traffic
    Tera-->>Maya: Fix options: precision, fraud caught, time, risk
    Maya->>CS: Approves "Undo the pipeline update" (confirms "This changes production")
    CS->>Audit: Log the approval and the change
    CS->>TD: Apply the approved fix only
    Tera->>TD: Verify: precision against the estimate
    Tera-->>Maya: Precision back to 90.1% · incident report
```

| Step | What happens | Problem it solves |
|---|---|---|
| **1 Alert** | Tera has already started, because read-only access makes that safe. | Late start |
| **2 Answer first** | The cause comes first, in the console or in VS Code. | Switching tools |
| **3 Challenge** | Tera tests Maya's theory, shows it at 4%, and logs the challenge. | Waiting on MLOps |
| **4 Fix options** | Each fix is replayed on 56 hours of real traffic. | Acting on a guess |
| **5 Approve** | Maya sees expected precision, fraud caught, scope and rollback, then confirms. | Unsafe changes |
| **6 Verify** | Tera checks precision after the fix against its own estimate. | Failed fixes going unnoticed |

### How Tera behaves: closed, nudging, open

Tera is a collaborator, not a chat window. It works in the background and speaks only when it has something to say.

```mermaid
stateDiagram-v2
    [*] --> Working: Alert fires
    Working: Closed, working<br/>launcher + status chip
    HasNews: Closed, has news<br/>unread badge + nudge card
    Open: Open<br/>docked side panel
    Walkthrough: Walkthrough<br/>page dims, one piece of evidence at a time

    Working --> HasNews: Finds something
    HasNews --> Open: Maya opens it
    HasNews --> Walkthrough: "Walk me through it"
    HasNews --> Working: Dismissed / auto-dismiss after 7 s
    Walkthrough --> Open: Ends (Esc or last step)
    Open --> Working: Minimise
```

---

## 8. Trust: evidence, confidence and the data model (ERD)

**The trust moment** is when Maya decides whether to believe "72%". Tera shouldn't ask for trust; it should make itself checkable.

1. **Evidence strength in words**, not only colour, plus "I disagree" on every cause.
2. **Each finding links to its source query.** Maya can see, copy or re-run the exact SQL.
3. **Confidence is a visible sum:** a 20% starting share for each of five causes, plus 52 points of evidence.
4. **A stated test that would disprove the cause**, which the product checks after the fix.

### Data model

Every screen sits on one data model. Because every finding is stored with the query behind it, the interface can always answer "how do you know?".

```mermaid
erDiagram
    INCIDENT ||--o{ SOURCE_QUERY : runs
    SOURCE_QUERY ||--o{ EVIDENCE : yields
    EVIDENCE }o--|| HYPOTHESIS : "adds points to"
    INCIDENT ||--o{ HYPOTHESIS : "ranks"
    HYPOTHESIS ||--o{ RECOMMENDATION : suggests
    RECOMMENDATION ||--o| APPROVAL : "decided by"
    APPROVAL ||--o| OUTCOME : "checked by"
    OUTCOME }o--|| INCIDENT : reopens
    INCIDENT ||--o{ AUDIT_ENTRY : logs

    INCIDENT {
        string incident_id PK
        string status "includes reopened"
    }
    SOURCE_QUERY {
        string query_id PK
        string incident_id FK
        string sql "read-only"
    }
    EVIDENCE {
        string evidence_id PK
        string query_id FK
        string finding
        int points "plus or minus"
    }
    HYPOTHESIS {
        string hypothesis_id PK
        int prior "20 percent share"
        int confidence "prior plus sum of points"
        string proves_wrong_if
    }
    RECOMMENDATION {
        string option_id PK
        float replay_precision
        float fraud_caught
    }
    APPROVAL {
        string approval_id PK
        string approver_id FK
        string decision "approve or challenge"
    }
    OUTCOME {
        string outcome_id PK
        float actual
        float estimate
        bool missed "missed means reopen"
    }
    AUDIT_ENTRY {
        string entry_id PK
        string actor
        string action "append-only"
    }
```

| Entity | What it holds | What it lets the UI do |
|---|---|---|
| **Incident** | The case and its status, including "reopened" | Reopen when a fix misses |
| **SourceQuery** | The exact read-only SQL Tera ran | "See the query", copy, download, re-run |
| **Evidence** | One finding, and how many points it moved confidence | Show each piece's weight |
| **Hypothesis** | A cause: its prior, the sum of points, and what would prove it wrong | Confidence as a visible sum |
| **Recommendation** | A fix option with replayed precision and fraud caught | Compare costs before acting |
| **Approval** | Maya's decision: approve or challenge | The gate; challenges are recorded too |
| **Outcome** | Actual result against the estimate | Detect a wrong diagnosis |
| **AuditEntry** | Actor and action, append-only | A complete, tamper-evident trail |

`Outcome` and the `reopened` status were added while building the prototype, when the wrong-diagnosis state needed somewhere to live.

---

## 9. Failure states

For an agent, the failure states are the product. In this prototype each state is a prepared scenario. You can switch between them from **Demo scenarios** in the left rail of the console.

| State | Trigger | What Tera does | Problem it solves |
|---|---|---|---|
| **Low confidence** | Pipeline logs don't answer in 30 s; confidence falls to 46%. | Withholds a fix and names the one check that would settle it. *Check again* takes it to 72%. | Overconfidence with missing data |
| **Conflicting evidence** | Pipeline 44% against promotion 41%: within 5 points. | Doesn't pick one; asks Maya the deciding question. | Guessing between equal causes |
| **Wrong diagnosis** | After the fix, precision stays at 84.2%; Tera expected 90.1%. | Detects the miss, reopens the case, finds a hidden threshold setting, and explains what it got wrong. | Failed fixes going unnoticed |
| **Partial access** | No access to the server change log. | Says one source couldn't be checked and marks it as a gap. | Silent blind spots |

<table>
<tr>
<td width="33%"><img src="docs/images/13-low-confidence.png" alt="Low confidence state"><br/><sub><b>Low confidence.</b> "I can't confirm the cause yet."</sub></td>
<td width="33%"><img src="docs/images/14-conflicting-evidence.png" alt="Conflicting evidence state"><br/><sub><b>Conflicting evidence.</b> Two causes look equally likely; Tera asks.</sub></td>
<td width="33%"><img src="docs/images/15-wrong-diagnosis.png" alt="Wrong diagnosis state"><br/><sub><b>Wrong diagnosis.</b> Precision stayed at 84.2%; Tera reopens.</sub></td>
</tr>
</table>

---

## 10. Autonomy, governance and trade-offs

**Autonomy is a design dial.** Tera works alone on reading and reasoning; a person owns every action.

```mermaid
flowchart LR
    D[Detect] --> RC[Recognize] --> RS[Reason] --> RM[Recommend] --> MD{{"Maya decides"}} --> CH[Change] --> V[Verify]
    MD -- "Challenge or new context → reason again" --> RS
    V -- "Result misses its estimate → reopen" --> RS

    classDef tera fill:#EEF1FE,stroke:#3458F4
    classDef human fill:#FDEDE4,stroke:#EA7A2F
    classDef write fill:#E7F5EC,stroke:#15803D
    class D,RC,RS,RM,V tera
    class MD human
    class CH write
```

<sub>Blue: Tera on its own, read-only. Orange: Maya approves (the hard stop). Green: the gated write.</sub>

### Key decisions

| Chose | Rejected | Why |
|---|---|---|
| A workspace with an agent | A chat window | Evidence needs room |
| Read-only + approval | Auto-fix when sure | People decide |
| Confidence as a sum | One opaque score | It can be checked |
| Replay-tested options | A single action | Costs stay visible |
| Checks run in Teradata | Extracting the data | Privacy and scale |

### Governance

| Rule | How |
|---|---|
| **Privacy** | Checks run inside Teradata; customer IDs are masked. No data is extracted. |
| **Audit** | Every read, decision and write is logged, append-only, kept 7 years. |
| **Never** | A write without an approval record. The rule is enforced in the action, not only in the button. |

### Every failure mode has a designed state

| Failure | Designed state |
|---|---|
| A source times out | Lower confidence |
| No access to a source | Shown as a gap |
| Two causes tie | Ask Maya |
| The fix misses its estimate | Reopen |
| A query errors | Retry and log it |

---

## 11. Screen-by-screen walkthrough

**Recognize: what happened.** A timeline with every change on one time axis, and the one input that moved.

<img src="docs/images/05-recognize.png" alt="Recognize: precision timeline and what changed in the data" width="900">

**Reason: why it happened.** Ranked causes, each with its evidence, the points each piece adds, and *I disagree* on every row.

<img src="docs/images/06-reason.png" alt="Reason: ranked causes with evidence and confidence" width="900">

**Where Tera looked.** Every source, the queries it ran and how long they took. "All checks ran inside Teradata. No data was extracted."

<img src="docs/images/12-where-tera-looked.png" alt="Where Tera looked: sources and queries" width="900">

**Challenge.** Maya says "I think it's the server upgrade". Tera checks again and explains why it disagrees.

<img src="docs/images/07-challenge.png" alt="Maya challenges the diagnosis and Tera checks again" width="640">

<table>
<tr>
<td width="55%"><b>Fix options.</b> Each option replayed on real traffic: precision, fraud caught, time to apply and risk, side by side.<br/><br/><img src="docs/images/08-fix-options.png" alt="Fix options compared"></td>
<td width="45%"><b>Approve.</b> Scope, rollback and expected results, then an explicit "This changes production" confirmation.<br/><br/><img src="docs/images/09-approve.png" alt="Approval sheet"></td>
</tr>
</table>

**Outcome.** Precision back to 90.1%, measured against the estimate, with suggested follow-ups (such as turning the key check into a standing one).

<img src="docs/images/10-outcome.png" alt="Outcome: precision recovered" width="900">

**Audit log.** Every read, decision and write, by Tera, Maya or the system.

<img src="docs/images/11-audit-log.png" alt="Audit log" width="900">

---

## 12. Design system

- **shadcn/ui** (new-york-v4, Radix) on Tailwind CSS v4: Sidebar, Breadcrumb, Tabs, Card, Table, Dialog, Sheet, Popover, Tooltip, and shadcn's chat primitives for Tera's panel.
- **Inter**, square-ish corners (`--radius: 0.375rem`), Teradata blue `#3458F4` as the primary colour. Light theme by default; dark from the account menu.
- **The gradient belongs to Tera only** (launcher, nudges, highlights, the suggested-next-step card), so it's always clear what the AI said and what is Maya's own data.
- **One home per fact.** Each number appears once; no decorative outlines.
- **Charts** are shadcn charts on Recharts: one y-axis per chart, 2 px monotone lines, hairline grids, colour-blind-checked series colours.
- **Copy for a stressful moment:** plain words, impact first. "Data pipeline update broke merchant categories", not "Schema drift in feature pipeline".
- **Responsive** with container queries. Tera docks beside the work at ≥1200 px and slides over the page below that.
- **Accessible:** keyboard and screen-reader support, reduced motion, and the walkthrough runs on ← → and Esc.

---

## 13. How it was built (AI process)

| Step | Work | Done by |
|---|---|---|
| 1 Frame | Brief into three testable assumptions | Designer |
| 2 System context | Sources, access rules, one write path | Designer + Claude |
| 3 Data model | Every claim traces to a query | Designer |
| 4 Prototype | Six scenarios on one engine, deployed | Claude Code |
| 5 Test | All six scenarios re-run after each change | Browser automation |
| 6 Review | Simplify copy, remove what does not help | Designer |

### Example: the approval rule lived only in the button

- **Problem.** A review of the finished code showed that nothing stopped an unconfirmed change except a disabled Approve button. The action that runs the change did not check the confirmation itself.
- **Root cause.** The AI-generated code put the rule in the interface. Any other path to the same action would have skipped it.
- **Fix.** The action now refuses to run unless an approval request is open, the person confirmed it, and a reason is given when they override Tera. A refusal is written to the audit log.
  ```ts
  approval?.confirmed !== true ? 'the change was not confirmed' : ...
  if (refused) { log('System', `Approval refused: ${refused}. Nothing was changed.`); return }
  ```

This is still a front-end prototype. In production the same check belongs on the server, in the change service.

The approval gate is a promise the interface makes to the user, so I treat a gap in it as a UX failure, not only a code issue.

---

## 14. What is real and what is simulated

| Simulated | Real |
|---|---|
| All data, source queries and results | The interaction model, states and approval gating |
| Tera's reasoning and replies (scripted, deterministic) | The audit log structure |
| Free-text input (keyword-routed replies; no LLM is called) | Keyboard and screen-reader support (designed for; not formally audited) |
| Ravi's reply, the change and the recovery | Reduced motion, light and dark themes, IST/UTC toggle |

Every check Tera "runs" is written as a real Teradata query (in-database functions such as `TD_CategoricalSummary`, or plain SQL), and each one can be opened, copied or downloaded as `.sql`.

---

## 15. Run it locally

Needs Node 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173. Designed for screens 1440 px wide or more; it also works on tablets and phones.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the dev server with hot reload |
| `npm run build` | Type-checks, then builds to `dist/` |
| `npm run preview` | Serves the production build |
| `npm run lint` | Lints with oxlint |

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS v4 · shadcn/ui · Recharts · Framer Motion · lucide-react. No backend. Deployed on Vercel from `main`.

---

## 16. Project structure

```
src/
  Root.tsx                start screen → approach 1 (console) or approach 2 (VS Code)
  Chooser.tsx             the start screen
  App.tsx                 approach 1: app shell, incident page, situation card
  vscode/                 approach 2: the VS Code extension (editor, files, Tera sidebar)
  data.ts                 the scenario: metrics, events, sources, queries, causes, fix options
  engine.ts               the scripted agent: stages, scenarios, walkthrough, audit log
  index.css               theme tokens (light and dark), chart colours, motion
  components/
    Mail.tsx              the alert email both approaches start from
    ProductTour.tsx       the guided tour
    Home.tsx              home (alerts first) and the incidents list
    AgentLauncher.tsx     Tera closed: launcher, status chip, nudges
    AgentPanel.tsx        Tera open: messages, sources, composer
    Spotlight.tsx         walkthrough and "Show me" highlights
    Timeline.tsx          Recognize: precision timeline, every change on one axis
    Reasoning.tsx         Recognize: what changed in the data
    Causes.tsx            Reason: ranked causes, evidence, where Tera looked
    Query.tsx             "See the query": SQL, copy, .sql download
    Decision.tsx          Recommend: fix options, approval sheet
    Outcome.tsx           applying the fix, recovery, outcome, audit log, report
    charts.tsx            shadcn charts used across the views
    ui/                   shadcn/ui components (new-york-v4)
docs/images/              screenshots used in this README
```

---

<div align="center"><sub>Designed by Abhay Singh · December 2026 · Agentic AI Design Challenge for Teradata</sub></div>
