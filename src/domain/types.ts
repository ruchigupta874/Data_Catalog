export type Role = 'admin' | 'steward' | 'owner' | 'viewer';

/** Systems an asset or a description can come from. */
export type SourceId = 'SF' | 'DB' | 'S3' | 'BQ' | 'KF' | 'LK' | 'COL' | 'UC' | 'PV';

export type PhysicalType = 'table' | 'view' | 'parquet' | 'csv' | 'dashboard' | 'stream';

export type GovernanceType =
  | 'Data Product'
  | 'Reporting Asset'
  | 'Reference Data'
  | 'Master Data'
  | 'Analytical Model'
  | 'Visualization';

export const SCALAR_FIELDS = [
  'businessName',
  'description',
  'domain',
  'classification',
  'owner',
  'steward',
  'refreshFrequency',
] as const;
export type ScalarField = (typeof SCALAR_FIELDS)[number];
export type FieldKey = ScalarField | 'dqRules' | 'glossaryTerms';

export interface Person {
  name: string;
  initials: string;
  kind: 'person' | 'service' | 'team';
}

export interface Column {
  name: string;
  type: string;
  /** Load dates, audit columns and the like: hidden from mapping by default. */
  technical?: boolean;
}

export type GovTypeSource = { kind: 'person'; by: string } | { kind: 'catalog'; catalog: string };

/** A registered technical asset. Read-only here: it comes from the registration service. */
export interface Asset {
  id: string;
  name: string;
  path: string;
  source: SourceId;
  physicalType: PhysicalType;
  columns: Column[];
  updatedAgo: string;
  isNew?: boolean;
  governanceType?: GovernanceType;
  govTypeSource?: GovTypeSource;
  dq?: { score: number; rules: number; openIssues: number; lastRun: string } | null;
  lineage?: { upstream: string[]; downstream: string[] } | null;
}

/** What one system says about the asset. */
export interface SourceRecord {
  source: SourceId;
  ref: string;
  anchor?: boolean;
  values: Partial<Record<ScalarField, string>>;
}

export interface MatchCandidate {
  source: SourceId;
  ref: string;
  label: string;
  evidence: string;
  decision: 'suggested' | 'confirmed' | 'rejected';
  reason?: string;
}

export type Origin =
  | { kind: 'source'; source: SourceId }
  | { kind: 'agree'; sources: SourceId[] }
  | { kind: 'written'; by: string; basedOn?: SourceId };

export interface GoldenValue {
  value: string;
  origin: Origin;
}

export type GoldenMap = Partial<Record<ScalarField, GoldenValue>>;

export interface Snapshot {
  golden: Record<ScalarField, GoldenValue>;
  dqRules: string;
  terms: string[];
}

export type DraftState = 'draft' | 'in_review' | 'changes_requested';

export interface Comment {
  id: string;
  by: string;
  at: string;
  text: string;
}

export type SyncTargetId = 'COL' | 'UC' | 'PV';
export type SyncStatus = 'not_requested' | 'running' | 'succeeded' | 'partial' | 'failed' | 'unavailable';

export interface SyncTarget {
  id: SyncTargetId;
  status: SyncStatus;
  written?: number;
  errors?: { field: string; message: string }[];
  at?: string;
}

export interface ColumnMapping {
  termId: string;
  status: 'accepted' | 'suggested';
  reason: string;
}

/** Governance state of a Data Product. Exists once an asset has been promoted. */
export interface Product {
  assetId: string;
  promotedBy: string;
  matches: MatchCandidate[];
  sources: SourceRecord[];
  /** Values the steward picked or wrote. Fields where sources agree are derived, not stored. */
  golden: GoldenMap;
  aiSuggestion?: { field: ScalarField; value: string };
  dqRules: string;
  terms: string[];
  columnMap: Record<string, ColumnMapping>;
  draft: { version: number; state: DraftState } | null;
  approved: { version: number; snapshot: Snapshot; by: string; at: string } | null;
  review: { requestedBy: string; submittedAt: string; due: string; overdue?: boolean; dueSoon?: boolean; note: string; comments: Comment[] } | null;
  sync: SyncTarget[];
  marketplace: { accessPolicy: string | null; publishedVersion: number | null };
}

export interface GlossaryTerm {
  id: string;
  name: string;
  definition: string;
  domain: string;
  steward: string;
  status: 'approved' | 'draft' | 'proposed';
  synonyms: string[];
  related: string[];
  /** Links to assets that aren't Data Products in this demo. */
  extraLinks: string[];
  /** Column names that suggest this term during column mapping. */
  columnHints: string[];
  proposedBy?: string;
  proposedFor?: { assetId: string; column?: string };
}

export type AuditAction =
  | 'registered'
  | 'promoted'
  | 'match_confirmed'
  | 'match_rejected'
  | 'value_chosen'
  | 'edited'
  | 'term_linked'
  | 'term_unlinked'
  | 'term_proposed'
  | 'submitted'
  | 'withdrawn'
  | 'changes_requested'
  | 'approved'
  | 'new_version'
  | 'synced'
  | 'sync_partial'
  | 'published'
  | 'reconnected'
  | 'reminder';

export interface AuditEvent {
  id: string;
  at: string;
  by: string;
  action: AuditAction;
  assetId?: string;
  detail: string;
  version?: string;
}

export interface Connection {
  id: SourceId;
  name: string;
  kind: 'platform' | 'catalog';
  status: 'connected' | 'failed' | 'reconnecting';
  lastRun: string;
  assets?: number;
  newCount?: number;
  writeBack?: 'read_write' | 'read_only';
  error?: string;
}
