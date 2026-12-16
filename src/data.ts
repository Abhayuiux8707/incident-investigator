// Simulated environment for the prototype. All values are invented and documented.

export type Variant = 'standard' | 'low' | 'conflict' | 'partial' | 'wrong' | 'intended'

export const VARIANTS: { id: Variant; label: string; hint: string }[] = [
  { id: 'standard', label: 'High confidence', hint: 'Main path. The evidence points to one cause.' },
  { id: 'low', label: 'Low confidence', hint: 'Pipeline logs don’t respond, so Tera can’t confirm.' },
  { id: 'conflict', label: 'Conflicting evidence', hint: 'Two causes look equally likely.' },
  { id: 'partial', label: 'Partial access', hint: 'No access to the server change log.' },
  { id: 'wrong', label: 'Wrong diagnosis', hint: 'The first fix doesn’t work. Tera corrects itself.' },
  { id: 'intended', label: 'Expected change', hint: 'The drop was planned. Tera says so and suggests no fix.' },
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
    result: 'Only merchant category changed (drift 1.44) · 41 other inputs stable',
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
  q?: Query // the query that produced this finding, run inside Teradata
}

// ---------- queries ----------
// Every check runs inside Teradata (in-database functions or SQL). Nothing is extracted.
// stats: what the query touched. Every query returns a small summary; the rows never leave Teradata.
export type Query = { fn: string; sql: string; stats?: { scanned: string; returned: string; secs: number } }
// lookup: Tera read Teradata's guidelines before writing SQL, so it uses native functions.
// prep: groundwork before a query (reading a table's columns, previewing a plan). Not counted as a query.
export type SourceStep = { fn: string; what: string; ms: number; retried?: string; rows?: string; lookup?: boolean; prep?: boolean }

// Plain-language meaning of each function, for people new to Teradata.
export const FN_INFO: Record<string, string> = {
  TD_CategoricalSummary: 'Counts how often each category appears in a column.',
  TD_UnivariateStatistics: 'Works out the average, spread and percentiles of a column in one pass.',
  TD_GetRowsWithMissingValues: 'Finds the rows where a column is empty.',
  SQL: 'Standard SQL, run inside Teradata.',
  EXPLAIN: 'Shows how Teradata will run a query, without running it.',
  'HELP TABLE': 'Lists a table’s columns and their types.',
  TD_ColumnTransformer: 'Prepares raw inputs the same way the model was trained, using its saved settings.',
  TD_XGBoostPredict: 'Scores rows with a saved gradient-boosted model, inside the database.',
}
export const isNative = (fn: string) => fn.startsWith('TD_')

export const SOURCE_STEPS: Record<SourceId, SourceStep[]> = {
  monitoring: [
    { fn: 'Guidelines', what: 'Looked up the native statistics functions before writing any SQL', ms: 150, lookup: true },
    { fn: 'EXPLAIN', what: 'Previewed the plan before running it on 14.6M rows', ms: 100, prep: true },
    { fn: 'TD_UnivariateStatistics', what: 'Hourly precision vs the last 14 days', ms: 600, rows: '14.6M rows' },
    { fn: 'SQL', what: 'Traffic and server speed by hour', ms: 400, rows: '14.6M rows' },
  ],
  registry: [{ fn: 'SQL', what: 'Model version and threshold history, 30 days', ms: 300, rows: '412 rows' }],
  featureStore: [
    { fn: 'Guidelines', what: 'Looked up the native function for category drift before writing any SQL', ms: 200, lookup: true },
    { fn: 'HELP TABLE', what: 'Read the columns of fraud.features_scored before querying it', ms: 100, prep: true },
    { fn: 'TD_CategoricalSummary', what: 'Category mix of 42 inputs, training vs this weekend', ms: 1100, rows: '18.2M rows',
      retried: 'First run used a wrong argument name. Looked up the syntax and re-ran it.' },
    { fn: 'TD_GetRowsWithMissingValues', what: 'Rows missing merchant category', ms: 800, rows: '5.6M rows' },
  ],
  infraLog: [{ fn: 'SQL', what: 'Server and library changes, Sat 00:00 – 04:00', ms: 400, rows: '1.3K rows' }],
  pipelineLogs: [{ fn: 'SQL', what: 'Pipeline jobs and warnings, Sat 00:00 – 04:00', ms: 500, rows: '2.1K rows' }],
}

export const Q = {
  pipeDeploy: { fn: 'SQL', sql: `SELECT event_ts, job_name, version, level, message
FROM ops.pipeline_job_log
WHERE job_name = 'merchant_features_daily'
  AND event_ts BETWEEN TIMESTAMP '2026-12-04 18:30:00' AND TIMESTAMP '2026-12-04 22:30:00'
ORDER BY event_ts;`, stats: { scanned: '2.1K', returned: '6', secs: 0.4 } },
  psi: { fn: 'TD_CategoricalSummary', sql: `SELECT * FROM TD_CategoricalSummary (
  ON (SELECT * FROM fraud.features_scored
      WHERE score_ts >= TIMESTAMP '2026-12-04 20:40:00') AS InputTable
  USING TargetColumns ('merchant_category')
) AS weekend;
-- compared with the same summary on fraud.features_training;
-- drift (PSI) = SUM((w - t) * LN(w / t)) over categories`, stats: { scanned: '18.2M', returned: '64', secs: 4.1 } },
  onset: { fn: 'SQL', sql: `SELECT DATE_TRUNC('hour', score_ts) AS hr,
       AVG(CASE WHEN label = 1 THEN 1.0 ELSE 0 END) AS precision
FROM fraud.scored_alerts
WHERE score_ts BETWEEN TIMESTAMP '2026-12-04 06:30:00' AND TIMESTAMP '2026-12-07 04:30:00'
GROUP BY 1 ORDER BY 1;`, stats: { scanned: '14.6M', returned: '70', secs: 1.8 } },
  registryNoChange: { fn: 'SQL', sql: `SELECT model_id, version, threshold, changed_at, changed_by
FROM mlops.model_registry_history
WHERE model_id = 'fraud-score-v4.2'
  AND changed_at >= CURRENT_DATE - 30;`, stats: { scanned: '412', returned: '0', secs: 0.2 } },
  infraNominal: { fn: 'TD_UnivariateStatistics', sql: `SELECT * FROM TD_UnivariateStatistics (
  ON (SELECT window_label, latency_ms, is_error FROM ops.scoring_requests
      WHERE req_ts BETWEEN TIMESTAMP '2026-12-04 18:30:00' AND TIMESTAMP '2026-12-05 03:30:00') AS InputTable
  USING TargetColumns ('latency_ms', 'is_error')
        PartitionColumns ('window_label')
        Stats ('PERCENTILES', 'MEAN')
        Centiles (99)
) AS t;`, stats: { scanned: '9.8M', returned: '2', secs: 2.3 } },
  infraEvent: { fn: 'SQL', sql: `SELECT change_ts, service, change_type, description
FROM ops.infra_change_log
WHERE service = 'fraud-scoring'
  AND change_ts BETWEEN TIMESTAMP '2026-12-04 18:30:00' AND TIMESTAMP '2026-12-04 22:30:00';`, stats: { scanned: '1.3K', returned: '1', secs: 0.2 } },
  volume: { fn: 'SQL', sql: `SELECT DATE_TRUNC('hour', score_ts) AS hr, COUNT(*) AS txns
FROM fraud.features_scored
WHERE score_ts >= TIMESTAMP '2026-11-20 06:30:00'
GROUP BY 1 ORDER BY 1;`, stats: { scanned: '31.4M', returned: '408', secs: 2.6 } },
  promoDistribution: { fn: 'TD_UnivariateStatistics', sql: `SELECT * FROM TD_UnivariateStatistics (
  ON (SELECT txn_amount, velocity_1h FROM fraud.features_scored
      WHERE score_ts >= TIMESTAMP '2026-12-04 13:00:00') AS InputTable
  USING TargetColumns ('txn_amount', 'velocity_1h')
        Stats ('MEAN', 'STD', 'PERCENTILES')
) AS t;`, stats: { scanned: '5.2M', returned: '2', secs: 1.9 } },
  labels: { fn: 'SQL', sql: `SELECT AVG(CASE WHEN label_ts - score_ts <= INTERVAL '48' HOUR THEN 1.0 ELSE 0 END) AS on_time
FROM fraud.scored_alerts
WHERE score_ts >= CURRENT_DATE - 7;`, stats: { scanned: '3.4M', returned: '1', secs: 0.9 } },
  thresholdManifest: { fn: 'SQL', sql: `SELECT rev, applied_at, env_name, env_value
FROM ops.deploy_manifest_history
WHERE service = 'fraud-scoring' AND rev BETWEEN 213 AND 214
  AND env_name LIKE 'SCORE_THRESHOLD%';`, stats: { scanned: '96', returned: '2', secs: 0.1 } },
  flagRate: { fn: 'SQL', sql: `SELECT merchant_type,
       1000.0 * SUM(flagged) / COUNT(*) AS flags_per_1000
FROM fraud.scored_alerts
WHERE score_ts >= TIMESTAMP '2026-12-04 20:15:00'
GROUP BY 1;`, stats: { scanned: '14.6M', returned: '12', secs: 1.6 } },
  newMerchants: { fn: 'SQL', sql: `SELECT COUNT(*) AS new_merchants
FROM ref.merchants
WHERE joined_for_promo = 'Y' AND joined_at >= DATE '2026-12-04';`, stats: { scanned: '1.2M', returned: '1', secs: 0.3 } },
} satisfies Record<string, Query>

// How a fix was estimated: replay the last 56 hours of recorded traffic through the model, inside Teradata.
// The inputs are prepared with the model's saved fit tables, then scored with its saved model table.
const replaySql = (what: string, input: string, threshold: string) => `-- Replay: ${what}
WITH replay_input AS (
${input}
),
prepared AS (
  SELECT * FROM TD_ColumnTransformer (
    ON replay_input AS InputTable
    ON fraud.fit_onehot_v42 AS OneHotEncodingFitTable DIMENSION
    ON fraud.fit_scale_v42 AS ScaleFitTable DIMENSION
  ) AS p
),
scored AS (
  SELECT * FROM TD_XGBoostPredict (
    ON prepared AS InputTable PARTITION BY ANY
    ON fraud.model_fraud_v42 AS ModelTable DIMENSION
    USING IDColumn ('txn_id') Accumulate ('label') OutputProb ('true') Responses ('1')
  ) AS s
)
SELECT SUM(CASE WHEN prob_1 >= ${threshold} AND label = 1 THEN 1 ELSE 0 END) * 100.0
         / NULLIF(SUM(CASE WHEN prob_1 >= ${threshold} THEN 1 ELSE 0 END), 0) AS est_precision,
       SUM(CASE WHEN prob_1 >= ${threshold} AND label = 1 THEN 1 ELSE 0 END) * 100.0
         / NULLIF(SUM(label), 0) AS est_fraud_caught
FROM scored;`
const replayStats = { scanned: '2.8M', returned: '1', secs: 6.2 }
const RECORDED = `  SELECT * FROM fraud.features_scored
  WHERE score_ts >= TIMESTAMP '2026-12-04 20:30:00'   -- Sat 02:00 IST onwards`

export const REPLAY: Partial<Record<OptionId, Query>> = {
  revert: { fn: 'TD_XGBoostPredict', stats: replayStats, sql: replaySql('the last 56 hours, as if pipeline v3.8 had stayed live',
`  SELECT f.txn_id, f.label, f.txn_amount_zscore, f.velocity_1h, /* …the other 40 inputs… */
         m.merchant_category                       -- re-mapped with the v3.8 code list
  FROM fraud.features_scored f
  JOIN ref.merchant_map_v38 m ON m.mcc_code = f.mcc_code
  WHERE f.score_ts >= TIMESTAMP '2026-12-04 20:30:00'`, '0.72') },
  threshold: { fn: 'TD_XGBoostPredict', stats: replayStats, sql: replaySql('the last 56 hours at a threshold of 0.78', RECORDED, '0.78') },
  restoreThreshold: { fn: 'TD_XGBoostPredict', stats: replayStats, sql: replaySql('the last 56 hours without the 0.68 override (threshold 0.72)', RECORDED, '0.72') },
}

// The follow-up Tera drafts: turn this investigation's key check into a standing one.
export const SCHEDULED_CHECK: Query = { fn: 'SQL', sql: `-- 1. A reusable view: share of merchant categories missing in the last hour
REPLACE VIEW fraud.v_merchant_category_missing AS
SELECT CAST(SUM(CASE WHEN merchant_category IS NULL THEN 1 ELSE 0 END) AS FLOAT)
       / NULLIF(COUNT(*), 0) * 100 AS pct_missing
FROM fraud.features_scored
WHERE score_ts >= CURRENT_TIMESTAMP - INTERVAL '1' HOUR;

-- 2. A procedure anyone can call to run the check
REPLACE PROCEDURE ops.check_merchant_category()
BEGIN
  INSERT INTO ops.model_alerts (model_id, check_name, value, raised_at)
  SELECT 'fraud-score-v4.2', 'merchant_category_missing', pct_missing, CURRENT_TIMESTAMP
  FROM fraud.v_merchant_category_missing
  WHERE pct_missing > 5;   -- a row means: alert the model owner
END;

-- 3. Run it every hour (read-only on model data)
CALL ops.schedule_job('check_merchant_category', 'CALL ops.check_merchant_category();', 'HOURLY');` }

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
    q: Q.pipeDeploy,
    source: 'pipelineLogs', finding: 'Update v3.9 went live Sat 02:00 with a new list of merchant codes', direction: 'supports', weight: 0.9,
    detail: { kind: 'log', lines: [
      '2026-12-04T20:30:02Z INFO  deploy merchant_features_daily v3.9 (taxonomy=mcc-v5)',
      '2026-12-04T20:34:17Z WARN  14,203 merchant codes unmapped → UNKNOWN',
      '2026-12-04T20:34:17Z WARN  mapping coverage 69.1% (expected ≥ 99%)',
    ] },
  },
  psi: {
    q: Q.psi,
    source: 'featureStore', finding: 'Merchant category changed sharply (drift 1.44). Missing categories went from 0.4% to 31%', direction: 'supports', weight: 0.85,
    detail: { kind: 'table', lines: [
      'feature                 PSI    status',
      'merchant_category       1.44   severe',
      'txn_amount_zscore       0.07   stable',
      'distance_from_home      0.04   stable',
      'velocity_1h             0.06   stable',
    ] },
  },
  onset: {
    q: Q.onset,
    source: 'monitoring', finding: 'The drop began 10 min after the pipeline update, and 25 min after the server upgrade', direction: 'supports', weight: 0.6,
  },
  registryNoChange: {
    q: Q.registryNoChange,
    source: 'registry', finding: 'No model or threshold change since 12 Nov', direction: 'weakens', weight: 0.95,
  },
  infraNominal: {
    q: Q.infraNominal,
    source: 'monitoring', finding: 'Server response time 41 ms vs 40 ms normally. Errors unchanged', direction: 'weakens', weight: 0.7,
    detail: { kind: 'table', lines: [
      'window          p99_ms   errors   timeouts',
      'Sat 00:00-01:45   40      0.01%     0',
      'Sat 01:45-03:00   41      0.01%     0',
      'Sat 03:00-09:00   40      0.01%     0',
    ] },
  },
  infraEvent: {
    q: Q.infraEvent,
    source: 'infraLog', finding: 'Server upgrade and numpy patch at 01:45, the same night', direction: 'supports', weight: 0.25,
  },
  volume: {
    q: Q.volume,
    source: 'monitoring', finding: 'Traffic up 22% from Fri 18:30', direction: 'supports', weight: 0.35,
  },
  promoDistribution: {
    q: Q.promoDistribution,
    source: 'featureStore', finding: 'Spending amounts and frequency shifted slightly (drift under 0.10)', direction: 'neutral', weight: 0.2,
  },
  labels: {
    q: Q.labels,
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
        { source: 'featureStore', finding: '3,900 new merchants joined for the promotion on Fri', direction: 'supports', weight: 0.6, q: Q.newMerchants }],
        'If affected transactions are spread across all merchants, the pipeline update is the main cause.'),
      mk('infra', 'unlikely', 8, 'Server speed and errors are normal.', [E.infraEvent, E.infraNominal]),
      mk('label', 'ruled-out', 5, 'Fraud labels are arriving normally.', [E.labels]),
      mk('model', 'ruled-out', 2, 'The registry shows no change.', [E.registryNoChange]),
    ]
  }
  if (phase === 'reopened') {
    return [
      mk('threshold', 'supported', 71, 'The server upgrade also added a setting that lowered the decision threshold from 0.72 to 0.68. The model registry doesn’t track this kind of setting, so it still showed 0.72.', [
        { source: 'infraLog', finding: 'Server settings from 01:45 set a threshold override of 0.68', direction: 'supports', weight: 0.9, q: Q.thresholdManifest,
          detail: { kind: 'log', lines: [
            '# scoring-service deployment manifest · rev 214 · 2026-12-04T20:15Z',
            'env:',
            '  - name: SCORE_THRESHOLD_OVERRIDE',
            '    value: "0.68"   # added in rev 214 (was unset)',
          ] } },
        { source: 'monitoring', finding: 'Flags per 1,000 transactions up 11% since 01:45, across every merchant type', direction: 'supports', weight: 0.7, q: Q.flagRate },
      ], 'If this setting existed before the upgrade, it isn’t the cause.'),
      mk('pipeline', 'partial', 22, 'Undoing the pipeline update recovered about 1 point. It contributed, but it wasn’t the main cause.', [E.pipeDeploy, E.psi]),
      mk('promotion', 'partial', 5, 'A small effect.', [E.volume]),
      mk('model', 'ruled-out', 2, 'The registry shows no model change.', [E.registryNoChange]),
    ]
  }

  if (variant === 'intended' && phase === 'initial') {
    return [
      { ...mk('pipeline', 'supported', 88, 'The 02:00 update moved merchant data to the new taxonomy on purpose. Retired codes show as missing until model v4.3, trained on the new taxonomy, ships on Wednesday. Fraud Ops approved this dip in change CHG-3318.',
        [{ ...E.pipeDeploy, finding: 'Update v3.9 went live Sat 02:00 as planned in change CHG-3318', detail: { kind: 'log', lines: [
            '2026-12-04T20:30:02Z INFO  deploy merchant_features_daily v3.9 (taxonomy=mcc-v5) · change CHG-3318',
            '2026-12-04T20:34:17Z INFO  14,203 legacy merchant codes retired → UNKNOWN (planned, see CHG-3318)',
          ] } },
         { source: 'pipelineLogs', finding: 'CHG-3318, approved by Fraud Ops on 2 Dec: precision expected to dip to about 83% until v4.3 ships Wed', direction: 'supports', weight: 0.9,
           detail: { kind: 'text', lines: ['Change CHG-3318 · Merchant taxonomy migration (mcc-v5)', 'Approved: Fraud Operations, 2 Dec', 'Expected impact: precision 82–84% until fraud-score-v4.3 ships Wed 9 Dec', 'Floor: alert the owner if precision falls below 82%'] } },
         E.psi],
        'If precision falls below the 82% floor agreed in CHG-3318, or the dip lasts past Wednesday, this is no longer what was planned.'),
        title: 'Planned merchant taxonomy migration (v3.9)' },
      mk('promotion', 'unlikely', 6, 'Traffic rose 22%, but that doesn’t explain a drop this size.', [E.volume]),
      mk('infra', 'unlikely', 3, 'Same night, but server speed and errors are normal.', [E.infraEvent, E.infraNominal]),
      mk('label', 'ruled-out', 2, 'Fraud labels are arriving at the normal rate.', [E.labels]),
      mk('model', 'ruled-out', 1, 'The model and threshold haven’t changed.', [E.registryNoChange]),
    ]
  }

  const infraNotChecked = variant === 'partial'
  // The causes always add up to 100%: when one falls, its share moves to the others.
  return [
    mk('pipeline', 'supported', ctx ? 78 : infraChallenged ? (infraNotChecked ? 74 : 76) : 72, 'The update couldn’t recognise many new merchant codes, so 31% of transactions now have no merchant category. The model learned that a missing category often means fraud, so it flags these transactions.',
      [E.pipeDeploy, E.psi, E.onset],
      'If undoing the update doesn’t bring missing categories below 1% and precision above 89% within 2 hours, this is wrong.'),
    mk('promotion', 'partial', ctx ? 15 : infraChallenged ? 13 : 12, ctx
      ? 'Confirmed by you. It explains about 1 point of the drop, through a real change in how people spent.'
      : 'Traffic rose 22%. It could explain a small part of the drop. None of the connected sources show the promotion itself.',
      ctx ? [E.volume, E.promoDistribution, { source: 'user', finding: 'You: a weekend merchant promotion ran Fri–Sun', direction: 'supports', weight: 0.6 }]
          : [E.volume, E.promoDistribution]),
    infraNotChecked
      ? mk('infra', infraChallenged ? 'unlikely' : 'not-checked', ctx ? 4 : infraChallenged ? 6 : 9,
          infraChallenged ? 'Not checked directly. Server metrics look normal, and MLOps has been asked to confirm.' : 'Couldn’t check: no access to the server change log.',
          infraChallenged ? [E.infraNominal] : [])
      : mk('infra', infraChallenged ? 'ruled-out' : 'unlikely', ctx || infraChallenged ? 4 : 9,
          infraChallenged ? 'Checked again at your request. Server speed, errors and timeouts didn’t change.' : 'It happened the same night, but server speed and errors are normal.',
          infraChallenged ? [E.infraEvent, E.infraNominal] : [E.infraEvent, E.infraNominal]),
    mk('label', 'ruled-out', ctx ? 2 : 5, 'Fraud labels are arriving at the normal rate.', [E.labels]),
    mk('model', 'ruled-out', ctx ? 1 : 2, 'The model and threshold haven’t changed.', [E.registryNoChange]),
  ]
}

// ---------- remediation ----------
export type OptionId = 'revert' | 'threshold' | 'retrain' | 'wait' | 'restoreThreshold' | 'accept'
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
// Choosing a fix Tera didn't recommend needs at least this many characters of reason.
export const MIN_REASON = 8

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
  { id: 'wait', title: 'Do nothing for now', action: 'Leave production as it is and keep monitoring',
    precision: 83.0, recall: 78.4, time: '—', risk: 'High', reversible: true,
    scope: 'None', rollback: '—', note: 'Fraud Operations keeps reviewing about 1,900 extra flags a day.' },
]
export const ACCEPT_OPTION: RemediationOption = {
  id: 'accept', title: 'Keep the planned change', action: 'Record the drop as expected (CHG-3318) and hold this alert until v4.3 ships on Wednesday',
  precision: 83.0, recall: 78.4, time: 'Instant', risk: 'Low', reversible: true,
  scope: 'This alert only. Nothing changes in production.',
  rollback: 'Turn the alert back on (instant)', note: 'Fraud Ops keeps the extra reviews, as agreed, until Wednesday.',
}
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

export type PastIncident = {
  id: string; code: string; model: string; title: string; type: string; state: string; when: string; behaviour: string
  metric: { k: string; from: string; to: string; after: string }
  duration: string; approvedBy: string
  steps: { t: string; at: string; text: string }[]
  cause: string; confidence: number
  evidence: { source: string; finding: string }[]
  decision: string; outcome: string; followUp: string
}
export const OTHER_INCIDENTS: PastIncident[] = [
  { id: 'i2', code: 'INC-1987', model: 'fraud-score-v4.2', title: 'Fraud catch rate slowly fell over 3 weeks', type: 'Gradual drift', state: 'Resolved', when: '18 Nov',
    behaviour: 'No single change found, so confidence stayed low. Tera recommended retraining and showed the new fraud pattern it had spotted.',
    metric: { k: 'Fraud caught', from: '78.6%', to: '74.9%', after: '78.9%' }, duration: '6 days', approvedBy: 'Maya',
    steps: [
      { t: 'Detected', at: 'Tue 12 Nov', text: 'Fraud caught had slipped 0.2 points a day for three weeks, then crossed the 75% alert level.' },
      { t: 'Investigated', at: 'Tue 12 Nov', text: 'No pipeline, model or server change lined up with the decline. Confidence stayed low (41%), and Tera said so.' },
      { t: 'Decided', at: 'Wed 13 Nov', text: 'Maya approved retraining on the last 60 days, including a new pattern: small test payments before a large one.' },
      { t: 'Resolved', at: 'Mon 18 Nov', text: 'The retrained model caught 78.9% of fraud in a week of shadow scoring, then replaced v4.1.' },
    ],
    cause: 'Fraudsters changed tactics: many small test payments before a large one.', confidence: 41,
    evidence: [
      { source: 'Feature store', finding: 'Payments under ₹100 followed by one over ₹20,000 rose 3.4× in three weeks' },
      { source: 'Model registry', finding: 'No model or threshold change in the period' },
      { source: 'Pipeline logs', finding: 'No data updates in the period' },
    ],
    decision: 'Retrain on the last 60 days (approved by Maya).', outcome: 'Fraud caught back to 78.9%.', followUp: 'Added a monthly check for new spending patterns.' },
  { id: 'i3', code: 'INC-1952', model: 'credit-limit-v2', title: 'Slow responses, default values used', type: 'Infrastructure', state: 'Resolved', when: '09 Nov',
    behaviour: 'Feature store timeouts meant the model fell back to default values. Tera correctly identified infrastructure as the cause.',
    metric: { k: 'Response time', from: '96 ms', to: '410 ms', after: '101 ms' }, duration: '3 hours', approvedBy: 'Arjun (MLOps)',
    steps: [
      { t: 'Detected', at: 'Sat 09 Nov, 10:12', text: 'Response time jumped above 150 ms and suggested limits became unusually flat.' },
      { t: 'Investigated', at: '10:20', text: '22% of requests timed out on the feature store and used default values. 88% confident it was infrastructure.' },
      { t: 'Decided', at: '11:05', text: 'MLOps approved moving the feature store cache back to the previous cluster.' },
      { t: 'Resolved', at: '13:14', text: 'Timeouts dropped to zero and response time returned to 101 ms.' },
    ],
    cause: 'A cache cluster change made feature store lookups time out.', confidence: 88,
    evidence: [
      { source: 'Monitoring', finding: 'p99 response time 410 ms, up from 96 ms' },
      { source: 'Server change log', finding: 'Cache moved to a new cluster at 09:58' },
      { source: 'Feature store', finding: '22% of lookups timed out and fell back to defaults' },
    ],
    decision: 'Move the cache back to the previous cluster (approved by Arjun, MLOps).', outcome: 'Response time back to 101 ms, no defaults used.', followUp: 'Alert when more than 1% of lookups use default values.' },
  { id: 'i4', code: 'INC-1931', model: 'churn-v7', title: 'Precision looked like it dropped', type: 'Late labels', state: 'Closed · no action', when: '02 Nov',
    behaviour: 'A vendor outage delayed the labels. Tera recommended waiting, and the metric recovered on its own.',
    metric: { k: 'Precision', from: '75.8%', to: '61.2%', after: '75.4%' }, duration: '4 days', approvedBy: 'Maya',
    steps: [
      { t: 'Detected', at: 'Tue 29 Oct', text: 'Precision appeared to fall by 14 points overnight.' },
      { t: 'Investigated', at: 'Tue 29 Oct', text: 'Only 38% of labels had arrived, against 95% normally. The drop was a measurement gap, not a model problem.' },
      { t: 'Decided', at: 'Tue 29 Oct', text: 'Maya agreed to wait for the labels rather than change anything.' },
      { t: 'Closed', at: 'Sat 02 Nov', text: 'Labels arrived; precision was 75.4% all along.' },
    ],
    cause: 'A label vendor outage delayed outcomes, so precision was measured on too few labels.', confidence: 91,
    evidence: [
      { source: 'Monitoring', finding: 'Only 38% of labels arrived within 48 hours (normally 95%)' },
      { source: 'Feature store', finding: 'No change in inputs' },
    ],
    decision: 'Wait, no change (agreed by Maya).', outcome: 'Precision confirmed at 75.4% once labels arrived.', followUp: 'Precision is now shown as provisional while labels are late.' },
  { id: 'i5', code: 'INC-1904', model: 'aml-screen-v3', title: 'Worse results after a Friday release', type: 'Model change', state: 'Resolved', when: '24 Oct',
    behaviour: 'A new version went out with the wrong calibration. The rollback was recommended with high confidence and approved in 6 minutes.',
    metric: { k: 'Fraud caught', from: '92.0%', to: '86.3%', after: '92.1%' }, duration: '40 minutes', approvedBy: 'Priya (Compliance)',
    steps: [
      { t: 'Detected', at: 'Fri 24 Oct, 18:42', text: 'Detection fell 5.7 points within an hour of releasing v3.1.' },
      { t: 'Investigated', at: '18:47', text: 'The release used a calibration file from testing. 94% confident it was the release.' },
      { t: 'Decided', at: '18:53', text: 'Compliance approved rolling back to v3.0 in 6 minutes.' },
      { t: 'Resolved', at: '19:22', text: 'Detection returned to 92.1%.' },
    ],
    cause: 'Version 3.1 shipped with the wrong calibration file.', confidence: 94,
    evidence: [
      { source: 'Model registry', finding: 'v3.1 released 18:30 with calibration file calib-test-02' },
      { source: 'Monitoring', finding: 'Drop began 12 minutes after the release' },
    ],
    decision: 'Roll back to v3.0 (approved by Priya, Compliance).', outcome: 'Detection back to 92.1%.', followUp: 'Release checklist now checks the calibration file.' },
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
  { name: 'merchant_category', psi: 1.44 },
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
