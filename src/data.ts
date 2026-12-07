// Simulated environment for the prototype. All values are invented and documented.

export type Variant = 'standard' | 'low' | 'conflict' | 'partial' | 'wrong'

export const VARIANTS: { id: Variant; label: string; hint: string }[] = [
  { id: 'standard', label: 'High confidence', hint: 'Main path. The evidence points to one cause.' },
  { id: 'low', label: 'Low confidence', hint: 'Pipeline logs don’t respond, so the assistant can’t confirm.' },
  { id: 'conflict', label: 'Conflicting evidence', hint: 'Two causes look equally likely.' },
  { id: 'partial', label: 'Partial access', hint: 'No access to the server change log.' },
  { id: 'wrong', label: 'Wrong diagnosis', hint: 'The first fix doesn’t work. The assistant corrects itself.' },
]

export type SourceId = 'monitoring' | 'featureStore' | 'pipelineLogs' | 'registry' | 'infraLog'
export type SourceStatus = 'queued' | 'running' | 'done' | 'timeout' | 'denied'

export const SOURCES: Record<SourceId, { name: string; query: string; result: string; ms: number }> = {
  monitoring: {
    name: 'Monitoring',
    query: 'Precision, traffic and server speed, Fri 12:00 – Mon 09:00, vs the last 14 days',
    result: 'Drop started Sat 02:10 · traffic up 22% · servers normal',
    ms: 1400,
  },
  featureStore: {
    name: 'Feature store',
    query: 'How much each model input changed since training',
    result: 'Only merchant category changed (drift 0.41) · 41 other inputs stable',
    ms: 2300,
  },
  pipelineLogs: {
    name: 'Pipeline logs',
    query: 'Updates, job runs and warnings, Sat 00:00 – 04:00',
    result: 'Pipeline update v3.9 at 02:00 · 14,203 merchant codes not recognised',
    ms: 3100,
  },
  registry: {
    name: 'Model registry',
    query: 'Model version, threshold and settings, last 30 days',
    result: 'Model and threshold unchanged since 12 Nov',
    ms: 1800,
  },
  infraLog: {
    name: 'Server change log',
    query: 'Server, runtime and library changes, Sat 00:00 – 04:00',
    result: 'Server upgrade at 01:45 · numpy patch',
    ms: 2600,
  },
}
export const SOURCE_ORDER: SourceId[] = ['monitoring', 'registry', 'featureStore', 'infraLog', 'pipelineLogs']

// ---------- time ----------
// Base: Fri 4 Dec 2026 12:00 IST = 06:30 UTC. Series is hourly.
export const BASE_UTC = Date.UTC(2026, 11, 4, 6, 30)
export const HOURS = 70 // Fri 12:00 → Mon 10:00 IST
export const hourToDate = (h: number) => new Date(BASE_UTC + h * 3600_000)

export type TZ = 'IST' | 'UTC'
export function fmt(d: Date, tz: TZ, withDay = true) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: withDay ? 'short' : undefined,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: tz === 'IST' ? 'Asia/Kolkata' : 'UTC',
  }).format(d)
}

const noise = (i: number, a = 0.35) => Math.sin(i * 1.7) * a + Math.sin(i * 0.43) * a * 0.8
export const PRECISION: number[] = Array.from({ length: HOURS }, (_, i) => {
  let v = 91.1 + noise(i)
  if (i >= 7) v -= 0.6 // promotion effect from Fri 18:30
  if (i >= 14) v -= Math.min(1, (i - 14) / 2) * 7.2 // pipeline from Sat 02:10
  if (i === HOURS - 1) v = 83.0 // latest reading, as quoted everywhere
  return +v.toFixed(2)
})
export const UNKNOWN_RATE: number[] = Array.from({ length: HOURS }, (_, i) =>
  +(i < 14 ? 0.4 + Math.abs(noise(i, 0.1)) : i === HOURS - 1 ? 31 : 30.2 + noise(i, 0.6)).toFixed(1),
)

export type TimelineEvent = {
  id: string
  h: number
  label: string
  short: string
  kind: 'business' | 'infra' | 'pipeline' | 'alert'
  linkedCause?: CauseId
}
export const EVENTS: TimelineEvent[] = [
  { id: 'promo', h: 6.5, label: 'Weekend merchant promotion begins', short: 'Promotion starts', kind: 'business', linkedCause: 'promotion' },
  { id: 'infra', h: 13.75, label: 'Server upgrade and numpy patch on the scoring service', short: 'Server upgrade', kind: 'infra', linkedCause: 'infra' },
  { id: 'pipe', h: 14, label: 'Merchant data pipeline updated from v3.8 to v3.9', short: 'Pipeline update', kind: 'pipeline', linkedCause: 'pipeline' },
  { id: 'alert', h: 68.53, label: 'Alert: precision below 85% for 6 hours', short: 'Alert', kind: 'alert' },
]

// ---------- causes ----------
export type CauseId = 'pipeline' | 'promotion' | 'infra' | 'label' | 'model' | 'threshold'
export type CauseStatus = 'checking' | 'supported' | 'partial' | 'unlikely' | 'ruled-out' | 'unverified' | 'not-checked'

export type Evidence = {
  source: SourceId | 'user' | 'ravi' | 'segment'
  finding: string
  direction: 'supports' | 'weakens' | 'neutral'
  weight: number // 0..1
  detail?: { kind: 'log' | 'table' | 'text'; lines: string[] }
}

export type Cause = {
  id: CauseId
  title: string
  type: string
  status: CauseStatus
  confidence: number
  summary: string
  evidence: Evidence[]
  wouldChange?: string
}

const E = {
  pipeDeploy: {
    source: 'pipelineLogs', finding: 'Update v3.9 went live Sat 02:00 with a new list of merchant codes', direction: 'supports', weight: 0.9,
    detail: { kind: 'log', lines: [
      '2026-12-04T20:30:02Z INFO  deploy merchant_features_daily v3.9 (taxonomy=mcc-v5)',
      '2026-12-04T20:41:17Z WARN  14,203 merchant codes unmapped → UNKNOWN',
      '2026-12-04T20:41:17Z WARN  mapping coverage 69.1% (expected ≥ 99%)',
    ] },
  },
  psi: {
    source: 'featureStore', finding: 'Merchant category changed sharply (drift 0.41). Missing categories went from 0.4% to 31%', direction: 'supports', weight: 0.85,
    detail: { kind: 'table', lines: [
      'feature                 PSI    status',
      'merchant_category       0.41   severe',
      'txn_amount_zscore       0.07   stable',
      'distance_from_home      0.04   stable',
      'velocity_1h             0.06   stable',
    ] },
  },
  onset: {
    source: 'monitoring', finding: 'The drop began 10 min after the pipeline update, and 25 min after the server upgrade', direction: 'supports', weight: 0.6,
  },
  registryNoChange: {
    source: 'registry', finding: 'No model or threshold change since 12 Nov', direction: 'weakens', weight: 0.95,
  },
  infraNominal: {
    source: 'monitoring', finding: 'Server response time 41 ms vs 40 ms normally. Errors unchanged', direction: 'weakens', weight: 0.7,
    detail: { kind: 'table', lines: [
      'window          p99_ms   errors   timeouts',
      'Sat 00:00-01:45   40      0.01%     0',
      'Sat 01:45-03:00   41      0.01%     0',
      'Sat 03:00-09:00   40      0.01%     0',
    ] },
  },
  infraEvent: {
    source: 'infraLog', finding: 'Server upgrade and numpy patch at 01:45, the same night', direction: 'supports', weight: 0.25,
  },
  volume: {
    source: 'monitoring', finding: 'Traffic up 22% from Fri 18:30', direction: 'supports', weight: 0.35,
  },
  promoDistribution: {
    source: 'featureStore', finding: 'Spending amounts and frequency shifted slightly (drift under 0.10)', direction: 'neutral', weight: 0.2,
  },
  labels: {
    source: 'monitoring', finding: 'Fraud labels arriving at the normal rate (96% within 48 h)', direction: 'weakens', weight: 0.8,
  },
} satisfies Record<string, Evidence>

export const CAUSE_META: Record<CauseId, { title: string; type: string }> = {
  pipeline: { title: 'Data pipeline update broke merchant categories', type: 'Data' },
  promotion: { title: 'Weekend promotion changed spending', type: 'Real-world change' },
  infra: { title: 'Server upgrade on the scoring service', type: 'Infrastructure' },
  label: { title: 'Delayed fraud labels', type: 'Measurement' },
  model: { title: 'Model or threshold was changed', type: 'Model' },
  threshold: { title: 'Hidden threshold setting from the server upgrade', type: 'Configuration' },
}

const mk = (id: CauseId, status: CauseStatus, confidence: number, summary: string, evidence: Evidence[], wouldChange?: string): Cause => ({
  id, ...CAUSE_META[id], status, confidence, summary, evidence, wouldChange,
})

export type CauseFlags = { challenged: boolean; context: boolean; reopened: boolean; unblocked: boolean }

export function causesFor(variantIn: Variant, f: CauseFlags): Cause[] {
  const variant: Variant = (variantIn === 'low' || variantIn === 'conflict') && f.unblocked ? 'standard' : variantIn
  const infraChallenged = f.challenged
  const ctx = f.context
  const phase = f.reopened ? 'reopened' : 'initial'

  if (variant === 'low' && phase === 'initial') {
    return [
      mk('pipeline', 'unverified', 46, 'Only merchant category changed, which points to an upstream data change. But the pipeline logs that would confirm it didn’t respond.', [E.psi, E.onset],
        'The pipeline logs for Sat 01:30–03:00. If they show an update at 02:00, I’d be over 75% sure.'),
      mk('promotion', 'partial', 22, 'Traffic rose 22% with the promotion. It explains part of the change.', [E.volume, E.promoDistribution]),
      mk('infra', 'unlikely', 18, 'Same night, but server speed and errors are normal.', [E.infraEvent, E.infraNominal]),
      mk('label', 'unlikely', 9, 'Fraud labels are arriving normally.', [E.labels]),
      mk('model', 'ruled-out', 5, 'The registry shows no change.', [E.registryNoChange]),
    ]
  }
  if (variant === 'conflict' && phase === 'initial') {
    return [
      mk('pipeline', 'supported', 44, 'Merchant category went missing for 31% of transactions after the 02:00 update.', [E.pipeDeploy, E.psi, E.onset],
        'If most affected transactions come from the new promotion merchants, the promotion matters more.'),
      mk('promotion', 'supported', 41, '3,900 merchants joined for the promotion on Friday. Their codes may not be recognised.', [E.volume,
        { source: 'featureStore', finding: '3,900 new merchants joined for the promotion on Fri', direction: 'supports', weight: 0.6 }],
        'If affected transactions are spread across all merchants, the pipeline update is the main cause.'),
      mk('infra', 'unlikely', 8, 'Server speed and errors are normal.', [E.infraEvent, E.infraNominal]),
      mk('label', 'ruled-out', 5, 'Fraud labels are arriving normally.', [E.labels]),
      mk('model', 'ruled-out', 2, 'The registry shows no change.', [E.registryNoChange]),
    ]
  }
  if (phase === 'reopened') {
    return [
      mk('threshold', 'supported', 71, 'The server upgrade also added a setting that lowered the decision threshold from 0.72 to 0.68. The model registry doesn’t track this kind of setting, so it still showed 0.72.', [
        { source: 'infraLog', finding: 'Server settings from 01:45 set a threshold override of 0.68', direction: 'supports', weight: 0.9,
          detail: { kind: 'log', lines: [
            '# scoring-service deployment manifest · rev 214 · 2026-12-04T20:15Z',
            'env:',
            '  - name: SCORE_THRESHOLD_OVERRIDE',
            '    value: "0.68"   # added in rev 214 (was unset)',
          ] } },
        { source: 'monitoring', finding: 'Flags per 1,000 transactions up 11% since 01:45, across every merchant type', direction: 'supports', weight: 0.7 },
      ], 'If this setting existed before the upgrade, it isn’t the cause.'),
      mk('pipeline', 'partial', 22, 'Undoing the pipeline update recovered about 1 point. It contributed, but it wasn’t the main cause.', [E.pipeDeploy, E.psi]),
      mk('promotion', 'partial', 5, 'A small effect.', [E.volume]),
      mk('model', 'ruled-out', 2, 'The registry shows no model change.', [E.registryNoChange]),
    ]
  }

  const infraNotChecked = variant === 'partial'
  return [
    mk('pipeline', 'supported', ctx ? 78 : 72, 'The update couldn’t recognise many new merchant codes, so 31% of transactions now have no merchant category. The model learned that a missing category often means fraud, so it flags these transactions.',
      [E.pipeDeploy, E.psi, E.onset],
      'If undoing the update doesn’t bring missing categories below 1% and precision above 89% within 2 hours, this is wrong.'),
    mk('promotion', 'partial', ctx ? 15 : 12, ctx
      ? 'Confirmed by you. It explains about 1 point of the drop, through a real change in how people spent.'
      : 'Traffic rose 22%. It could explain a small part of the drop. None of the connected sources show the promotion itself.',
      ctx ? [E.volume, E.promoDistribution, { source: 'user', finding: 'You: a weekend merchant promotion ran Fri–Sun', direction: 'supports', weight: 0.6 }]
          : [E.volume, E.promoDistribution]),
    infraNotChecked
      ? mk('infra', infraChallenged ? 'unlikely' : 'not-checked', infraChallenged ? 6 : 9,
          infraChallenged ? 'Not checked directly. Server metrics look normal, and MLOps has been asked to confirm.' : 'Couldn’t check: no access to the server change log.',
          infraChallenged ? [E.infraNominal] : [])
      : mk('infra', infraChallenged ? 'ruled-out' : 'unlikely', infraChallenged ? 4 : 9,
          infraChallenged ? 'Checked again at your request. Server speed, errors and timeouts didn’t change.' : 'It happened the same night, but server speed and errors are normal.',
          infraChallenged ? [E.infraEvent, E.infraNominal] : [E.infraEvent, E.infraNominal]),
    mk('label', 'ruled-out', ctx ? 3 : 5, 'Fraud labels are arriving at the normal rate.', [E.labels]),
    mk('model', 'ruled-out', 0, 'The model and threshold haven’t changed.', [E.registryNoChange]),
  ]
}

// ---------- remediation ----------
export type OptionId = 'revert' | 'threshold' | 'retrain' | 'wait' | 'restoreThreshold'
export type RemediationOption = {
  id: OptionId
  title: string
  action: string
  precision: number
  recall: number
  time: string
  risk: 'Low' | 'Medium' | 'High'
  reversible: boolean
  scope: string
  rollback: string
  note: string
}
export const BASE_RECALL = 78.4

export const OPTIONS: RemediationOption[] = [
  { id: 'revert', title: 'Undo the pipeline update', action: 'Roll the merchant pipeline back to v3.8 and rebuild the last 56 hours of merchant data',
    precision: 90.1, recall: 78.1, time: 'About 12 min', risk: 'Low', reversible: true,
    scope: 'Merchant data pipeline only. The model doesn’t change.',
    rollback: 'Re-apply v3.9 (one step, about 4 min)', note: 'New promotion merchants stay unrecognised until the code list is fixed.' },
  { id: 'threshold', title: 'Raise the threshold to 0.78', action: 'Change the decision threshold from 0.72 to 0.78 in the model registry',
    precision: 88.0, recall: 74.2, time: 'About 2 min', risk: 'Medium', reversible: true,
    scope: 'Decision threshold, all transactions',
    rollback: 'Set it back to 0.72 (instant)', note: 'Treats the symptom, not the cause. Catches about 4 fewer frauds in every 100.' },
  { id: 'retrain', title: 'Retrain on the new categories', action: 'Retrain with the new merchant codes, validate, then test alongside the current model',
    precision: 91.3, recall: 78.6, time: '2–3 days', risk: 'Medium', reversible: true,
    scope: 'New model version. Needs validation sign-off.',
    rollback: 'The current model stays live until the new one is approved', note: 'Best long-term fix, but it doesn’t help today.' },
  { id: 'wait', title: 'Do nothing for now', action: 'Keep monitoring',
    precision: 83.0, recall: 78.4, time: '—', risk: 'High', reversible: true,
    scope: 'None', rollback: '—', note: 'Fraud Operations keeps reviewing about 1,900 extra flags a day.' },
]
export const RESTORE_OPTION: RemediationOption = {
  id: 'restoreThreshold', title: 'Remove the hidden threshold setting', action: 'Remove the threshold override from the scoring service settings and redeploy',
  precision: 90.4, recall: 78.0, time: 'About 6 min', risk: 'Low', reversible: true,
  scope: 'Scoring service settings only',
  rollback: 'Re-apply the previous settings (rev 214)', note: 'The pipeline undo stays in place.',
}

// Simulated replay curves (estimated precision over the replayed weekend window)
export function replayCurve(target: number): number[] {
  return PRECISION.slice(10).map((v, i) => (i < 4 ? v : +(target + noise(i, 0.25)).toFixed(2)))
}

export const OTHER_INCIDENTS = [
  { id: 'i2', model: 'fraud-score-v4.2', title: 'Fraud catch rate slowly fell over 3 weeks', type: 'Gradual drift', state: 'Resolved', when: '18 Nov',
    behaviour: 'No single change found, so confidence stayed low. The assistant recommended retraining and showed the new fraud pattern it had spotted.' },
  { id: 'i3', model: 'credit-limit-v2', title: 'Slow responses, default values used', type: 'Infrastructure', state: 'Resolved', when: '09 Nov',
    behaviour: 'Feature store timeouts meant the model fell back to default values. The assistant correctly identified infrastructure as the cause.' },
  { id: 'i4', model: 'churn-v7', title: 'Precision looked like it dropped', type: 'Late labels', state: 'Closed · no action', when: '02 Nov',
    behaviour: 'A vendor outage delayed the labels. The assistant recommended waiting, and the metric recovered on its own.' },
  { id: 'i5', model: 'aml-screen-v3', title: 'Worse results after a Friday release', type: 'Model change', state: 'Resolved', when: '24 Oct',
    behaviour: 'A new version went out with the wrong calibration. The rollback was recommended with high confidence and approved in 6 minutes.' },
]

// ---------- feature drift (Feature Store) ----------
const FEATURE_NAMES = [
  'txn_amount_zscore', 'velocity_1h', 'velocity_24h', 'distance_from_home', 'device_age_days', 'hour_of_day', 'card_present',
  'mcc_risk_score', 'merchant_age_days', 'ip_country_match', 'billing_shipping_match', 'avg_spend_30d', 'txn_count_7d',
  'declines_24h', 'new_device', 'email_age_days', 'phone_verified', 'cvv_attempts', 'currency_mismatch', 'weekend_flag',
  'is_ecommerce', 'is_recurring', 'chargeback_history', 'acct_age_days', 'credit_limit_util', 'pos_entry_mode',
  'terminal_risk', 'geo_velocity_kmh', 'merchant_txn_volume', 'customer_segment', 'prev_fraud_flag', 'login_failures_24h',
  'session_length_s', 'browser_risk', 'bin_risk', 'issuer_country', 'amount_round', 'time_since_last_txn', 'tokenised',
  '3ds_result', 'wallet_type',
]
export const FEATURE_DRIFT: { name: string; psi: number }[] = [
  { name: 'merchant_category', psi: 0.41 },
  ...FEATURE_NAMES.map((name, i) => ({ name, psi: +(0.085 - i * 0.0019 + Math.abs(Math.sin(i * 2.3)) * 0.012).toFixed(3) })),
].sort((a, b) => b.psi - a.psi)

// p99 latency of the scoring service (ms), hourly. Flat through the infra change.
export const LATENCY: number[] = Array.from({ length: HOURS }, (_, i) => +(40 + Math.sin(i * 1.3) * 0.8 + (i === 14 ? 0.9 : 0)).toFixed(1))

// ---------- spotlight targets (the agent can point at the workspace) ----------
export type SpotId = 'onset-gap' | 'drift' | 'matrix' | 'recommend' | 'latency' | 'coverage' | 'cause-pipeline' | 'cause-infra' | 'cause-threshold' | 'breakdown'
export const SPOTS: Record<SpotId, { note: string; focus?: [number, number]; overlay?: 'latency' }> = {
  'onset-gap': { note: 'The drop starts at 02:10: 10 minutes after the pipeline update, and 25 minutes after the server upgrade.', focus: [10, 22] },
  drift: { note: 'Only 1 of the model’s 42 inputs changed: merchant category. Everything else stayed normal.' },
  matrix: { note: 'Every possible cause, ranked by the evidence. Only the pipeline update is backed by three separate sources.' },
  recommend: { note: 'My suggested next step. It can be undone, and nothing happens until you approve it.' },
  latency: { note: 'Server response time stays flat at about 40 ms through the 01:45 upgrade.', focus: [8, 24], overlay: 'latency' },
  coverage: { note: 'What I could and couldn’t check. Anything I couldn’t check lowers my confidence.' },
  'cause-pipeline': { note: 'The most likely cause, and the evidence for it.' },
  'cause-infra': { note: 'The server upgrade happened the same night, but the metrics don’t support it.' },
  'cause-threshold': { note: 'What I missed: a setting that lowered the threshold to 0.68.' },
  breakdown: { note: 'Each piece of evidence shows how many points it moved my confidence, and the line underneath adds them up.' },
}
