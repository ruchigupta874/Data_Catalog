import { Link } from 'react-router';
import type { Asset, Product } from '../domain/types';
import { stageStates, syncSummary, type StageId, type StageState, STAGES, type Bucket, bucketIndex } from '../domain/stages';
import { sourceName } from '../domain/sources';
import { cn } from '../lib/cn';
import { Chip, Label } from './ui';
import { IconCheck, IconLock } from './icons';
import { ownerOf, useStore } from '../store/store';
import { ROLE_USER } from '../domain/people';

/* ---------------- Status parts ---------------- */

export function GovTypeChip({ asset }: { asset: Asset }) {
  if (!asset.governanceType) return <Chip tone="warn">Not classified</Chip>;
  return <Chip tone={asset.governanceType === 'Data Product' ? 'brand' : 'neutral'}>{asset.governanceType}</Chip>;
}

export function govTypeSourceLabel(asset: Asset): string {
  if (!asset.governanceType) return 'Set it with Promote';
  if (!asset.govTypeSource) return '';
  return asset.govTypeSource.kind === 'person' ? `Set by ${asset.govTypeSource.by}` : `From catalog (${asset.govTypeSource.catalog})`;
}

export function VersionBadges({ p }: { p: Product }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {p.approved && <Chip tone="ok">{p.draft ? `Approved v${p.approved.version} live` : `Approved v${p.approved.version}`}</Chip>}
      {p.draft?.state === 'draft' && <Chip>Draft v{p.draft.version}</Chip>}
      {p.draft?.state === 'in_review' && <Chip tone="info">Draft v{p.draft.version} in review</Chip>}
      {p.draft?.state === 'changes_requested' && <Chip tone="warn">Changes requested · v{p.draft.version}</Chip>}
    </span>
  );
}

export function SyncBadge({ p }: { p: Product }) {
  const s = syncSummary(p);
  if (s.running) return <Chip tone="info">Syncing…</Chip>;
  if (s.failed.length > 0) {
    const partial = s.failed.every((t) => t.status === 'partial');
    return (
      <Chip tone={partial ? 'warn' : 'err'} title={s.failed.map((t) => sourceName(t.id)).join(', ')}>
        {s.failed.length} of {s.requested.length} {partial ? 'partial' : 'failed'}
      </Chip>
    );
  }
  if (s.requested.length === 0) return <Chip tone="dash">Not requested</Chip>;
  return <Chip tone="ok">Synced · {s.succeeded.length}</Chip>;
}

export function MarketBadge({ p }: { p: Product }) {
  if (p.marketplace.publishedVersion) return <Chip tone="ok">Published v{p.marketplace.publishedVersion}</Chip>;
  if (p.approved) return <Chip tone="info">Eligible · not published</Chip>;
  return <Chip tone="dash">Not eligible</Chip>;
}

export function StatusStrip({ asset, p }: { asset: Asset; p?: Product }) {
  return (
    <div className="flex flex-wrap gap-x-[26px] gap-y-2.5 border-t border-slate-100 pt-3">
      <div className="flex flex-col gap-1">
        <Label>Registration</Label>
        <Chip tone="ok">Registered · {asset.source}</Chip>
      </div>
      <div className="flex flex-col gap-1">
        <Label>Governance type</Label>
        <GovTypeChip asset={asset} />
      </div>
      <div className="flex flex-col gap-1">
        <Label>Version</Label>
        {p ? <VersionBadges p={p} /> : <Chip tone="dash">No business metadata</Chip>}
      </div>
      <div className="flex flex-col gap-1">
        <Label>Sync</Label>
        {p ? <SyncBadge p={p} /> : <Chip tone="dash">Not requested</Chip>}
      </div>
      <div className="flex flex-col gap-1">
        <Label>Marketplace</Label>
        {p ? <MarketBadge p={p} /> : <Chip tone="dash">Not eligible</Chip>}
      </div>
    </div>
  );
}

/* ---------------- Stage tracker ---------------- */

function StageDot({ s }: { s: StageState }) {
  const base = 'flex size-[26px] shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold';
  if (s.status === 'done')
    return (
      <span className={cn(base, 'border-emerald-700 bg-emerald-700 text-white')}>
        <IconCheck size={13} strokeWidth={3} />
      </span>
    );
  if (s.status === 'current') return <span className={cn(base, 'border-brand-600 bg-brand-600 text-white')}>{s.n}</span>;
  if (s.status === 'attention') return <span className={cn(base, 'border-amber-600 bg-amber-50 text-amber-800')}>!</span>;
  if (s.status === 'locked')
    return (
      <span className={cn(base, 'border-line-strong bg-white text-muted')}>
        <IconLock size={12} strokeWidth={2.5} />
      </span>
    );
  return <span className={cn(base, 'border-line-strong bg-white text-muted')}>{s.n}</span>;
}

export function StageTracker({ asset, p, active }: { asset: Asset; p?: Product; active?: StageId }) {
  const role = useStore((s) => s.role);
  const owner = p ? ownerOf(p) : undefined;
  const states = stageStates(asset, p, owner && owner === ROLE_USER[role] ? 'you' : owner);
  return (
    <nav aria-label="Governance stages" className="flex flex-wrap overflow-hidden rounded-xl border border-line bg-white">
      {states.map((s, i) => {
        const isActive = s.id === active;
        return (
          <Link
            key={s.id}
            to={`/products/${asset.id}/${s.id}`}
            aria-current={isActive ? 'step' : undefined}
            className={cn(
              'flex min-w-0 flex-[1_1_150px] items-center gap-2.5 px-3.5 py-3 no-underline',
              i < states.length - 1 && 'border-r border-slate-100',
              isActive ? 'bg-brand-50 shadow-[inset_0_-3px_0_var(--color-brand-600)]' : 'hover:bg-slate-50',
            )}
          >
            <StageDot s={s} />
            <span className="flex min-w-0 flex-col">
              <b className="text-[13px] text-ink">
                {s.n} · {s.label}
              </b>
              <span className={cn('truncate text-xs', s.warn ? 'font-semibold text-amber-800' : 'text-muted')}>{s.note}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Six small segments showing progress through the stages, for tables. */
export function MiniProgress({ bucket }: { bucket: Bucket }) {
  const idx = bucketIndex(bucket);
  return (
    <span className="inline-flex gap-[3px]" aria-hidden="true">
      {STAGES.map((s, i) => (
        <i key={s.id} className={cn('block h-1.5 w-3.5 rounded-full', i < idx || bucket === 'live' ? 'bg-emerald-600' : i === idx ? 'bg-brand-600' : 'bg-slate-200')} />
      ))}
    </span>
  );
}
