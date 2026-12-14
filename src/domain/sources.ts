import type { SourceId } from './types';

export const SOURCE_NAME: Record<SourceId, string> = {
  SF: 'Snowflake',
  DB: 'Databricks',
  S3: 'Amazon S3',
  BQ: 'BigQuery',
  KF: 'Kafka',
  LK: 'Looker',
  COL: 'Collibra',
  UC: 'Unity Catalog',
  PV: 'Microsoft Purview',
};

export const sourceName = (s: SourceId) => SOURCE_NAME[s];
