import { Q } from '../data'

// Maya's repo for the fraud model, as she has it open in her editor.
export type FileId = 'train' | 'serving' | 'config' | 'transform' | 'readme' | 'qDeploy' | 'qDrift'
export type Lang = 'py' | 'yaml' | 'md' | 'sql'
export type RepoFile = { name: string; path: string; lang: Lang; text: string; readOnly?: boolean }

export const CONFIG_V39 = `# merchant_features_daily: builds merchant features for fraud-score
job: merchant_features_daily
schedule: "0 2 * * *"              # daily at 02:00 IST
source:
  provider: merchant_taxonomy
  version: v3.9                    # new taxonomy provider, rolled out Sat 02:00
  taxonomy: mcc-v5
output:
  table: fraud.features_scored
  columns: [merchant_id, merchant_category, merchant_age_days]
on_unknown_category: set_null
backfill_hours: 56
owner: data-engineering`

export const CONFIG_V38 = CONFIG_V39
  .replace('  version: v3.9                    # new taxonomy provider, rolled out Sat 02:00', '  version: v3.8')
  .replace('  taxonomy: mcc-v5', '  taxonomy: mcc-v4')

export const CONFIG_REVERTED = CONFIG_V39
  .replace('  version: v3.9                    # new taxonomy provider, rolled out Sat 02:00', '  version: v3.8                    # rolled back by Tera, approved by Maya (INC-2041)')
  .replace('  taxonomy: mcc-v5', '  taxonomy: mcc-v4')

export const FILES: Record<FileId, RepoFile> = {
  train: { name: 'train.py', path: 'models/fraud_score_v4_2/train.py', lang: 'py', text: `"""Experiment: add merchant_age_days to fraud-score."""
from teradataml import create_context, DataFrame
from sklearn.ensemble import HistGradientBoostingClassifier
import mlflow

FEATURES = [
    "amount", "merchant_category", "merchant_age_days",
    "card_age_days", "hour_of_day", "country_mismatch",
]

def load(split: str) -> DataFrame:
    # Features are read inside Teradata; only the sample comes back
    return DataFrame("fraud.features_scored").loc[lambda d: d.split == split]

def train():
    with mlflow.start_run(run_name="merchant_age_v1"):
        df = load("train").to_pandas()
        model = HistGradientBoostingClassifier(max_depth=8, learning_rate=0.05)
        model.fit(df[FEATURES], df["is_fraud"])
        return model

if __name__ == "__main__":
    create_context(host="vantage-prod", logmech="BROWSER")
    train()` },
  serving: { name: 'serving.yaml', path: 'models/fraud_score_v4_2/serving.yaml', lang: 'yaml', text: `model: fraud-score-v4.2
endpoint: /score/card
threshold: 0.72                    # unchanged since 12 Nov
features: 42
fallback_on_missing: default_value` },
  config: { name: 'config.yaml', path: 'pipelines/merchant_features_daily/config.yaml', lang: 'yaml', text: CONFIG_V39 },
  transform: { name: 'transform.py', path: 'pipelines/merchant_features_daily/transform.py', lang: 'py', text: `from teradataml import DataFrame

def merchant_category(df: DataFrame, taxonomy: DataFrame) -> DataFrame:
    # Map raw merchant codes to categories using the taxonomy table
    joined = df.join(taxonomy, on="merchant_code", how="left")
    # Codes missing from the taxonomy come back empty (set_null)
    return joined.select(["merchant_id", "merchant_category"])` },
  readme: { name: 'README.md', path: 'README.md', lang: 'md', text: `# fraud-model

Card fraud scoring for production traffic.
Pipelines run inside Teradata; see pipelines/ for feature jobs.` },
  qDeploy: { name: 'pipeline_deploy.sql', path: '.tera/queries/pipeline_deploy.sql', lang: 'sql', readOnly: true,
    text: `-- Written and run by Tera for INC-2041, inside Teradata (read-only)\n${Q.pipeDeploy.sql}` },
  qDrift: { name: 'feature_drift.sql', path: '.tera/queries/feature_drift.sql', lang: 'sql', readOnly: true,
    text: `-- Written and run by Tera for INC-2041, inside Teradata (read-only)\n${Q.psi.sql}` },
}

export const TREE: { dir: string; files: FileId[]; tera?: boolean }[] = [
  { dir: '.tera/queries', files: ['qDeploy', 'qDrift'], tera: true },
  { dir: 'models/fraud_score_v4_2', files: ['serving', 'train'] },
  { dir: 'pipelines/merchant_features_daily', files: ['config', 'transform'] },
  { dir: '', files: ['readme'] },
]
