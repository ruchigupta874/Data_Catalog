import type { Asset, Product } from './types';
import { conflictSummary, pendingMatches } from './golden';
import { enrichValid, isComplete } from './completeness';

export type StageId = 'classify' | 'resolve' | 'enrich' | 'glossary' | 'review' | 'publish';
export type Bucket = Exclude<StageId, 'classify'> | 'live';

export const STAGES: { id: StageId; n: number; label: string }[] = [
  { id: 'classify', n: 1, label: 'Classify' },
  { id: 'resolve', n: 2, label: 'Resolve' },
  { id: 'enrich', n: 3, label: 'Enrich' },
  { id: 'glossary', n: 4, label: 'Glossary' },
  { id: 'review', n: 5, label: 'Review' },
  { id: 'publish', n: 6, label: 'Publish' },
];

export type StageStatus = 'done' | 'current' | 'attention' | 'locked' | 'todo';

export interface StageState {
  id: StageId;
  n: number;
  label: string;
  status: StageStatus;
  note: string;
  /** Note should be shown in the attention colour even on the current stage. */
  warn?: boolean;
}

export function syncSummary(p: Product) {
  const requested = p.sync.filter((t) => t.status !== 'not_requested' && t.status !== 'unavailable');
  const failed = p.sync.filter((t) => t.status === 'failed' || t.status === 'partial');
  const running = p.sync.some((t) => t.status === 'running');
  const succeeded = requested.filter((t) => t.status === 'succeeded');
  return { requested, failed, running, succeeded, allDone: requested.length > 0 && failed.length === 0 && !running };
}

export function isLive(p: Product): boolean {
  return !!p.approved && p.marketplace.publishedVersion === p.approved.version && syncSummary(p).allDone;
}

/** Which stage the product's open work is in, for the pipeline and the "next step" button. */
export function currentBucket(p: Product): Bucket {
  if (p.draft) {
    if (p.draft.state === 'in_review') return 'review';
    if (pendingMatches(p) > 0 || conflictSummary(p).unresolved.length > 0) return 'resolve';
    const e = enrichValid(p);
    if (e.valid < e.total) return 'enrich';
    if (p.terms.length === 0) return 'glossary';
    return 'review';
  }
  if (p.approved) return isLive(p) ? 'live' : 'publish';
  return 'resolve';
}

export function stageStates(asset: Asset, p: Product | undefined, ownerName?: string): StageState[] {
  const classified = asset.governanceType === 'Data Product';
  if (!p || !classified) {
    return STAGES.map((s) =>
      s.id === 'classify'
        ? { ...s, status: 'current', note: asset.governanceType ? asset.governanceType : 'Not classified' }
        : { ...s, status: 'todo', note: 'Not started' },
    );
  }

  const bucket = currentBucket(p);
  const conflicts = conflictSummary(p);
  const pending = pendingMatches(p);
  const enrich = enrichValid(p);
  const complete = isComplete(p);
  const sync = syncSummary(p);
  const draft = p.draft;

  const status = (id: StageId, done: boolean): StageStatus => {
    if (id === bucket) return 'current';
    return done ? 'done' : 'todo';
  };

  const resolveDone = pending === 0 && conflicts.unresolved.length === 0;
  const resolveNote = !draft
    ? 'Done'
    : pending > 0
      ? `${pending} match${pending > 1 ? 'es' : ''} to confirm`
      : conflicts.unresolved.length > 0
        ? `${conflicts.unresolved.length} conflict${conflicts.unresolved.length > 1 ? 's' : ''} left`
        : conflicts.fields.length > 0
          ? `Done · ${conflicts.fields.length} conflicts`
          : 'Done · no conflicts';

  const enrichDone = !draft || enrich.valid === enrich.total;
  const glossaryDone = !draft || p.terms.length > 0;

  let review: StageState;
  if (!draft) review = { ...STAGES[4], status: 'done', note: `Approved v${p.approved?.version}` };
  else if (draft.state === 'in_review')
    review = { ...STAGES[4], status: 'current', note: ownerName ? `Waiting for ${ownerName}` : 'In review' };
  else if (draft.state === 'changes_requested')
    review = { ...STAGES[4], status: bucket === 'review' ? 'current' : 'attention', note: 'Changes requested', warn: true };
  else if (complete) review = { ...STAGES[4], status: status('review', false), note: 'Ready to submit' };
  else review = { ...STAGES[4], status: 'locked', note: 'Unlocks at 100%' };

  let publish: StageState;
  if (!p.approved) publish = { ...STAGES[5], status: 'todo', note: 'Not started' };
  else if (draft) publish = { ...STAGES[5], status: 'done', note: `v${p.approved.version} live` };
  else if (isLive(p)) publish = { ...STAGES[5], status: 'done', note: `Published v${p.approved.version}` };
  else if (sync.failed.length > 0)
    publish = { ...STAGES[5], status: 'current', note: sync.failed.length === 1 ? '1 target needs retry' : `${sync.failed.length} targets need retry`, warn: true };
  else if (sync.running) publish = { ...STAGES[5], status: 'current', note: 'Syncing…' };
  else publish = { ...STAGES[5], status: 'current', note: p.marketplace.publishedVersion ? 'Sync not requested' : 'Not published yet' };

  return [
    { ...STAGES[0], status: 'done', note: 'Done' },
    {
      ...STAGES[1],
      status: status('resolve', resolveDone),
      note: resolveNote,
      warn: bucket === 'resolve' && (pending > 0 || conflicts.unresolved.length > 0),
    },
    { ...STAGES[2], status: status('enrich', enrichDone), note: draft ? `${enrich.valid} of ${enrich.total} valid` : 'Done' },
    {
      ...STAGES[3],
      status: status('glossary', glossaryDone),
      note: draft ? (p.terms.length ? `${p.terms.length} term${p.terms.length > 1 ? 's' : ''} linked` : 'No terms yet') : 'Done',
    },
    review,
    publish,
  ];
}

export function bucketLabel(b: Bucket): string {
  return b === 'live' ? 'Live' : STAGES.find((s) => s.id === b)!.label;
}

export function bucketIndex(b: Bucket): number {
  return b === 'live' ? 6 : STAGES.findIndex((s) => s.id === b);
}
