import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ownerOf, useStore } from '../store/store';
import { PageBody, Topbar } from '../components/layout/AppShell';
import { Banner, Bar, Button, Chip, FilterChip, LinkButton, PageTitle, SourceTag, TABLE, TD, TH } from '../components/ui';
import { MarketBadge, MiniProgress, SyncBadge, VersionBadges } from '../components/governance';
import { currentBucket, bucketLabel, STAGES, syncSummary, type Bucket } from '../domain/stages';
import { completeness } from '../domain/completeness';
import { conflictSummary, goldenValue, includedSources, pendingMatches } from '../domain/golden';
import { ROLE_USER } from '../domain/people';
import { can } from '../domain/permissions';
import type { Product } from '../domain/types';
import { cn } from '../lib/cn';
import { IconChevronRight } from '../components/icons';

const BUCKETS: Bucket[] = ['resolve', 'enrich', 'glossary', 'review', 'publish', 'live'];

function bucketNote(b: Bucket, items: Product[]): { text: string; tone: 'warn' | 'err' | 'ok' | 'muted' } {
  if (items.length === 0) return { text: 'Nothing here', tone: 'muted' };
  switch (b) {
    case 'resolve':
      return { text: `${items.length} with source conflicts`, tone: 'warn' };
    case 'enrich':
      return { text: `${items.length} missing fields`, tone: 'warn' };
    case 'glossary':
      return { text: `${items.length} with no terms`, tone: 'warn' };
    case 'review': {
      const overdue = items.filter((p) => p.review?.overdue).length;
      const waiting = items.filter((p) => p.draft?.state === 'in_review').length;
      return overdue ? { text: `${overdue} overdue`, tone: 'err' } : { text: waiting ? `${waiting} waiting` : 'Ready to submit', tone: 'muted' };
    }
    case 'publish': {
      const failed = items.filter((p) => syncSummary(p).failed.length > 0).length;
      return failed ? { text: `${failed} sync failed`, tone: 'err' } : { text: 'Not published yet', tone: 'muted' };
    }
    case 'live':
      return { text: 'Up to date', tone: 'ok' };
  }
}

function nextAction(p: Product, role: string): { label: string; stage: string; primary: boolean } {
  const b = currentBucket(p);
  if (b === 'resolve') return { label: 'Resolve', stage: 'resolve', primary: role === 'steward' };
  if (b === 'enrich') return { label: p.draft?.state === 'changes_requested' ? 'Fix' : 'Enrich', stage: 'enrich', primary: role === 'steward' };
  if (b === 'glossary') return { label: 'Link terms', stage: 'glossary', primary: role === 'steward' };
  if (b === 'review') return { label: p.draft?.state === 'in_review' ? (role === 'owner' ? 'Review' : 'View') : 'Submit', stage: 'review', primary: true };
  if (b === 'publish') return { label: 'Publish', stage: 'publish', primary: role === 'owner' || role === 'admin' };
  return { label: 'Open', stage: 'publish', primary: false };
}

export function DataProducts() {
  const products = useStore((s) => s.products);
  const assets = useStore((s) => s.assets);
  const role = useStore((s) => s.role);
  const remind = useStore((s) => s.remindOwners);
  const toast = useStore((s) => s.toast);
  const [params, setParams] = useSearchParams();
  const stage = (params.get('stage') as Bucket | 'mine' | null) ?? null;

  const list = useMemo(() => Object.values(products), [products]);
  const byBucket = useMemo(() => {
    const m = new Map<Bucket, Product[]>();
    BUCKETS.forEach((b) => m.set(b, []));
    list.forEach((p) => m.get(currentBucket(p))!.push(p));
    return m;
  }, [list]);

  const me = ROLE_USER[role];
  const rows = list
    .filter((p) => (stage === 'mine' ? goldenValue(p, 'steward') === me || ownerOf(p) === me : stage ? currentBucket(p) === stage : true))
    .sort((a, b) => BUCKETS.indexOf(currentBucket(a)) - BUCKETS.indexOf(currentBucket(b)));

  const unclassified = assets.filter((a) => !a.governanceType).length;
  const conflicted = byBucket.get('resolve')!;
  const missing = list.filter((p) => p.draft && completeness(p).pct < 100);
  const avg = list.length ? Math.round(list.reduce((n, p) => n + completeness(p).pct, 0) / list.length) : 0;

  const setStage = (s: Bucket | 'mine' | null) => {
    const next = new URLSearchParams(params);
    if (!s || s === stage) next.delete('stage');
    else next.set('stage', s);
    setParams(next);
  };

  return (
    <>
      <Topbar crumbs={[{ label: 'Govern' }, { label: 'Data Products' }]} />
      <PageBody>
        <PageTitle
          title="Data Products"
          subtitle={`${list.length} products · governance applies to Data Products only`}
          actions={<Chip tone="brand">Average completeness {avg}%</Chip>}
        />

        {conflicted.length > 0 && (
          <Banner
            tone="warn"
            title={`${conflicted.length} data product${conflicted.length > 1 ? 's have' : ' has'} conflicting metadata from more than one source`}
            actions={
              <>
                <LinkButton size="sm" variant="warn" to={`/products/${conflicted[0].assetId}/resolve`}>
                  Start resolving
                </LinkButton>
                <Button size="sm" onClick={() => setStage('resolve')}>
                  View list
                </Button>
              </>
            }
          >
            <div className="mt-2 flex flex-wrap gap-2">
              {conflicted.map((p) => (
                <Link key={p.assetId} to={`/products/${p.assetId}/resolve`} className="inline-flex h-[30px] items-center gap-1.5 rounded-full border border-line bg-white px-2.5 text-xs text-ink no-underline hover:border-amber-400">
                  <span className="mono font-bold">{p.assetId}</span>
                  {includedSources(p).map((s) => (
                    <SourceTag key={s.source} id={s.source} />
                  ))}
                  {pendingMatches(p) > 0 && <span className="text-muted">+{pendingMatches(p)} to confirm</span>}
                </Link>
              ))}
            </div>
          </Banner>
        )}

        <section aria-label="Pipeline by stage" className="flex flex-col gap-2">
          <span className="text-[11px] font-bold tracking-wider text-muted uppercase">Pipeline by stage · click to filter</span>
          <div className="flex flex-wrap items-stretch gap-1.5">
            <Link
              to="/catalog?filter=unclassified"
              className="flex min-w-0 flex-[1_1_118px] flex-col gap-1.5 rounded-xl border border-line bg-white p-3.5 text-ink no-underline hover:border-brand-200"
            >
              <span className="flex items-center gap-2">
                <StageNum n={1} />
                <b className="text-[13px]">Classify</b>
              </span>
              <span className="text-[28px] leading-8 font-extrabold">{unclassified}</span>
              <span className="text-xs text-muted">Not classified, in Catalog</span>
            </Link>
            {BUCKETS.map((b) => {
              const items = byBucket.get(b)!;
              const note = bucketNote(b, items);
              const active = stage === b;
              const n = b === 'live' ? 0 : STAGES.findIndex((s) => s.id === b) + 1;
              return (
                <div key={b} className="flex flex-[1_1_118px] items-stretch gap-1.5">
                  <span className="flex items-center text-slate-400" aria-hidden="true">
                    <IconChevronRight size={16} />
                  </span>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStage(b)}
                    className={cn(
                      'flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl border bg-white p-3.5 text-left hover:border-brand-200',
                      active ? 'border-2 border-brand-600 bg-[#F8F9FF] p-[13px] shadow-[0_6px_18px_rgba(79,70,229,.14)]' : 'border-line',
                      b === 'live' && !active && 'bg-[#F6FEFA]',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      {b === 'live' ? <StageNum n={0} done /> : <StageNum n={n} active={active} />}
                      <b className="text-[13px]">{bucketLabel(b)}</b>
                    </span>
                    <span className="text-[28px] leading-8 font-extrabold">{items.length}</span>
                    <span className={cn('text-xs', note.tone === 'warn' && 'font-semibold text-amber-800', note.tone === 'err' && 'font-semibold text-red-700', note.tone === 'ok' && 'font-semibold text-emerald-700', note.tone === 'muted' && 'text-muted')}>
                      {note.text}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={!stage} onClick={() => setStage(null)}>All {list.length}</FilterChip>
          {stage && stage !== 'mine' && <FilterChip active onClick={() => setStage(null)}>Stage: {bucketLabel(stage)} ×</FilterChip>}
          <FilterChip active={stage === 'mine'} onClick={() => setStage('mine')}>Mine</FilterChip>
          <span className="flex-1" />
          {missing.length > 0 && can(role, 'remind') && (
            <Button
              size="sm"
              onClick={() => {
                remind(missing.map((p) => p.assetId));
                toast(`Reminder sent to the owners of ${missing.length} products with missing fields.`);
              }}
            >
              Remind owners ({missing.length})
            </Button>
          )}
          {byBucket.get('enrich')!.length > 0 && (
            <LinkButton size="sm" to={`/products/${byBucket.get('enrich')![0].assetId}/enrich`}>
              Fix next
            </LinkButton>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className={TABLE + ' min-w-[1060px]'}>
            <thead>
              <tr>
                <th scope="col" className={TH} style={{ width: '20%' }}>Data product</th>
                <th scope="col" className={TH} style={{ width: '13%' }}>Progress</th>
                <th scope="col" className={TH} style={{ width: '11%' }}>Completeness</th>
                <th scope="col" className={TH} style={{ width: '12%' }}>Source conflicts</th>
                <th scope="col" className={TH} style={{ width: '14%' }}>Version</th>
                <th scope="col" className={TH} style={{ width: '12%' }}>Sync · Market</th>
                <th scope="col" className={TH} style={{ width: '9%' }}>Owner</th>
                <th scope="col" className={TH} style={{ width: '9%' }}>Next step</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const b = currentBucket(p);
                const c = completeness(p);
                const conf = conflictSummary(p);
                const pend = pendingMatches(p);
                const act = nextAction(p, role);
                const name = goldenValue(p, 'businessName') || p.approved?.snapshot.golden.businessName.value;
                return (
                  <tr key={p.assetId}>
                    <td className={TD}>
                      <div className="flex flex-col gap-0.5">
                        <Link to={`/products/${p.assetId}`} className="mono text-xs font-bold text-ink no-underline hover:text-brand-700">
                          {p.assetId}
                        </Link>
                        <span className="text-xs text-muted">{name || 'Name not set'}</span>
                      </div>
                    </td>
                    <td className={TD}>
                      <div className="flex flex-col gap-1">
                        <MiniProgress bucket={b} />
                        <span className="text-xs text-muted">{b === 'live' ? 'Live' : `Stage ${STAGES.findIndex((s) => s.id === b) + 1} · ${bucketLabel(b)}`}</span>
                      </div>
                    </td>
                    <td className={TD}>
                      <span className="flex items-center gap-2">
                        <Bar pct={c.pct} width={56} />
                        <b>{c.pct}%</b>
                      </span>
                      <span className="text-xs text-muted">{c.total - c.valid ? `${c.total - c.valid} missing` : 'All valid'}</span>
                    </td>
                    <td className={TD}>
                      {pend > 0 ? (
                        <Chip tone="warn">{pend} match{pend > 1 ? 'es' : ''} to confirm</Chip>
                      ) : conf.unresolved.length > 0 ? (
                        <Chip tone="warn">{conf.unresolved.length} unresolved</Chip>
                      ) : conf.fields.length > 0 ? (
                        <Chip tone="ok">{conf.fields.length} resolved</Chip>
                      ) : (
                        <span className="text-xs text-muted">No conflict</span>
                      )}
                    </td>
                    <td className={TD}>
                      <VersionBadges p={p} />
                    </td>
                    <td className={TD}>
                      <div className="flex flex-col items-start gap-1">
                        {p.approved ? <SyncBadge p={p} /> : <span className="text-xs text-muted">Sync —</span>}
                        <MarketBadge p={p} />
                      </div>
                    </td>
                    <td className={TD + ' text-xs'}>{ownerOf(p) || <span className="text-muted">Not set</span>}</td>
                    <td className={TD}>
                      <LinkButton size="sm" variant={act.primary ? 'primary' : 'default'} to={`/products/${p.assetId}/${act.stage}`}>
                        {act.label} →
                      </LinkButton>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className={TD + ' py-10 text-center text-muted'}>
                    No data products in this stage.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="m-0 text-xs text-muted">
          Showing {rows.length} of {list.length}. Products move through Classify → Resolve → Enrich → Glossary → Review → Publish.
        </p>
      </PageBody>
    </>
  );
}

function StageNum({ n, active, done }: { n: number; active?: boolean; done?: boolean }) {
  return (
    <span
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold',
        done ? 'border-emerald-700 bg-emerald-700 text-white' : active ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong bg-white text-muted',
      )}
    >
      {done ? '✓' : n}
    </span>
  );
}
