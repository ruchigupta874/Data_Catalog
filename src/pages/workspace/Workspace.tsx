import type { ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { ownerOf, stewardOf, useAsset, useProduct, useStore } from '../../store/store';
import { PageBody, Topbar, type Crumb } from '../../components/layout/AppShell';
import { Banner, Button, Card, Chip, EmptyState, Label, LinkButton, Person, TABLE, TD, TH } from '../../components/ui';
import { StageTracker, StatusStrip, govTypeSourceLabel } from '../../components/governance';
import { IconDatabase, IconTable } from '../../components/icons';
import { currentBucket, STAGES, type StageId } from '../../domain/stages';
import { goldenValue } from '../../domain/golden';
import { sourceName } from '../../domain/sources';
import { can } from '../../domain/permissions';
import type { Asset, Product } from '../../domain/types';
import { cn } from '../../lib/cn';
import { ResolveStage } from './ResolveStage';
import { EnrichStage } from './EnrichStage';
import { GlossaryStage } from './GlossaryStage';
import { ReviewStage } from './ReviewStage';
import { PublishStage } from './PublishStage';

const REF_TABS = [
  { id: 'schema', label: 'Schema' },
  { id: 'quality', label: 'Data quality' },
  { id: 'lineage', label: 'Lineage' },
  { id: 'history', label: 'History' },
] as const;
type RefTab = (typeof REF_TABS)[number]['id'];
type Tab = StageId | RefTab;

const isStage = (t: string): t is StageId => STAGES.some((s) => s.id === t);

export function Workspace() {
  const { assetId, tab } = useParams();
  const asset = useAsset(assetId);
  const p = useProduct(assetId);
  const location = useLocation();
  const fromInbox = (location.state as { from?: string } | null)?.from === 'inbox';

  if (!asset) return <NotFoundAsset id={assetId} />;
  if (!tab) {
    const to = p ? (currentBucket(p) === 'live' ? 'publish' : currentBucket(p)) : 'classify';
    return <Navigate to={`/products/${asset.id}/${to}`} replace state={location.state} />;
  }
  const t = tab as Tab;
  const stageTab = isStage(t) ? t : null;

  const crumbs: Crumb[] = [
    ...(fromInbox ? [{ label: 'My work' }, { label: 'Inbox', to: '/inbox' }] : [{ label: 'Govern' }, { label: 'Data Products', to: '/products' }]),
    { label: asset.name, to: `/products/${asset.id}`, mono: true },
    { label: stageTab ? STAGES.find((s) => s.id === stageTab)!.label : REF_TABS.find((r) => r.id === t)?.label ?? t },
  ];

  return (
    <>
      <Topbar crumbs={crumbs} />
      <PageBody className="gap-4 pb-6">
        <AssetHeader asset={asset} p={p} />
        <WorkspaceBanners asset={asset} p={p} />
        <nav aria-label="Asset sections" className="flex flex-wrap gap-1 border-b border-line">
          <TabLink to={`/products/${asset.id}/${stageTab ?? (p ? (currentBucket(p) === 'live' ? 'publish' : currentBucket(p)) : 'classify')}`} active={!!stageTab}>
            Governance workflow
          </TabLink>
          {REF_TABS.map((r) => (
            <TabLink key={r.id} to={`/products/${asset.id}/${r.id}`} active={t === r.id}>
              {r.label}
              {r.id === 'schema' && <Chip className="h-[18px] px-1.5 text-[11px]">{asset.columns.length}</Chip>}
            </TabLink>
          ))}
        </nav>
        {stageTab && <StageTracker asset={asset} p={p} active={stageTab} />}
      </PageBody>

      <div className="flex flex-1 flex-col">
        {stageTab === 'classify' && <ClassifyStage asset={asset} p={p} />}
        {stageTab && stageTab !== 'classify' && !p && <NotGoverned asset={asset} />}
        {stageTab === 'resolve' && p && <ResolveStage asset={asset} p={p} />}
        {stageTab === 'enrich' && p && <EnrichStage asset={asset} p={p} />}
        {stageTab === 'glossary' && p && <GlossaryStage asset={asset} p={p} />}
        {stageTab === 'review' && p && <ReviewStage asset={asset} p={p} />}
        {stageTab === 'publish' && p && <PublishStage asset={asset} p={p} />}
        {t === 'schema' && <SchemaTab asset={asset} p={p} />}
        {t === 'quality' && <QualityTab asset={asset} p={p} />}
        {t === 'lineage' && <LineageTab asset={asset} />}
        {t === 'history' && <HistoryTab asset={asset} />}
      </div>
    </>
  );
}

function TabLink({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        '-mb-px inline-flex h-[38px] items-center gap-1.5 border-b-2 px-3 text-[13px] font-semibold no-underline',
        active ? 'border-brand-600 text-brand-600' : 'border-transparent text-muted hover:text-ink',
      )}
    >
      {children}
    </Link>
  );
}

function AssetHeader({ asset, p }: { asset: Asset; p?: Product }) {
  const role = useStore((s) => s.role);
  const startNewVersion = useStore((s) => s.startNewVersion);
  const navigate = useNavigate();
  const name = p ? goldenValue(p, 'businessName') || p.approved?.snapshot.golden.businessName.value : '';
  const canEditApproved = p && p.approved && !p.draft && can(role, 'editDraft');
  return (
    <Card className="flex flex-col gap-3.5 px-5 py-[18px]">
      <div className="flex flex-wrap items-start gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[11px] bg-brand-100 text-brand-600">
          {asset.physicalType === 'table' || asset.physicalType === 'view' ? <IconTable size={22} /> : <IconDatabase size={22} />}
        </span>
        <div className="flex min-w-[300px] flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="mono m-0 text-[19px] leading-[26px] font-bold">{asset.name}</h1>
          </div>
          <p className="m-0 text-[13px] text-muted">
            {name || 'Business name not set yet'} · {asset.physicalType[0].toUpperCase() + asset.physicalType.slice(1)} in {sourceName(asset.source)} · <span className="mono text-xs">{asset.path.split(':').slice(1).join(':')}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          {p && (
            <>
              <div className="flex flex-col gap-1">
                <Label>Owner</Label>
                <span className="text-[13px]"><Person name={ownerOf(p)} /></span>
              </div>
              <div className="flex flex-col gap-1">
                <Label>Steward</Label>
                <span className="text-[13px]"><Person name={stewardOf(p)} /></span>
              </div>
            </>
          )}
          {canEditApproved && (
            <Button
              variant="primary"
              onClick={() => {
                startNewVersion(asset.id);
                navigate(`/products/${asset.id}/enrich`);
              }}
            >
              Edit · starts v{p!.approved!.version + 1}
            </Button>
          )}
        </div>
      </div>
      <StatusStrip asset={asset} p={p} />
    </Card>
  );
}

function WorkspaceBanners({ asset, p }: { asset: Asset; p?: Product }) {
  const role = useStore((s) => s.role);
  const withdraw = useStore((s) => s.withdraw);
  if (!p) return null;
  const out: ReactNode[] = [];
  if (p.draft?.state === 'changes_requested') {
    const comments = p.review?.comments ?? [];
    const last = comments.at(-1);
    out.push(
      <Banner key="chg" tone="warn" title={`Changes requested${last ? ` by ${last.by}` : ''}`}>
        {last ? `"${last.text}"` : 'See comments in stage 5.'} Fix the fields, then submit again from stage 4 or 5.
      </Banner>,
    );
  }
  if (p.draft?.state === 'in_review' && can(role, 'editDraft')) {
    out.push(
      <Banner
        key="lock"
        tone="info"
        title={`Draft v${p.draft.version} is locked while ${ownerOf(p)} reviews it`}
        actions={
          <Button size="sm" onClick={() => withdraw(asset.id)}>
            Withdraw to edit
          </Button>
        }
      >
        Nothing can change until it's approved or sent back.
      </Banner>,
    );
  }
  if (p.approved && p.draft) {
    out.push(
      <Banner key="live" tone="info" title={`Approved v${p.approved.version} is live`}>
        You're working on draft v{p.draft.version}. Business users keep seeing v{p.approved.version} until v{p.draft.version} is approved and published.
      </Banner>,
    );
  }
  return <>{out}</>;
}

/* ---------------- Stage 1: Classify ---------------- */

function ClassifyStage({ asset, p }: { asset: Asset; p?: Product }) {
  const role = useStore((s) => s.role);
  const promote = useStore((s) => s.promote);
  const navigate = useNavigate();
  return (
    <>
      <div className="px-6">
        <Card className="flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold tracking-wider text-brand-600 uppercase">Stage 1 of 6</span>
            <h2 className="m-0 text-[17px] font-bold">Classify</h2>
            <p className="m-0 text-[13px] text-muted">Set the governance type. Physical type comes from registration and can't be changed here.</p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
            <div className="flex flex-col gap-1"><Label>Physical type</Label><span className="mono text-sm">{asset.physicalType}</span></div>
            <div className="flex flex-col gap-1"><Label>Governance type</Label><span className="text-sm font-semibold">{asset.governanceType ?? 'Not classified'}</span></div>
            <div className="flex flex-col gap-1"><Label>Set by</Label><span className="text-sm">{govTypeSourceLabel(asset)}</span></div>
            <div className="flex flex-col gap-1"><Label>Promoted by</Label><span className="text-sm">{p?.promotedBy ?? '—'}</span></div>
          </div>
          {!asset.governanceType && (
            <Banner tone="warn" title="Not a Data Product yet">
              Promote it to start the governance workflow. Only Data Products need the 9 required fields and certification in release 1.
            </Banner>
          )}
        </Card>
      </div>
      <ActionBar>
        <span className="flex-1 text-[13px] text-muted">{asset.governanceType ? `Classified as ${asset.governanceType}` : 'Promote from here or from the Catalog'}</span>
        {!asset.governanceType && can(role, 'promote') && (
          <Button
            variant="primary"
            onClick={() => {
              promote([asset.id], 'Data Product');
              navigate(`/products/${asset.id}/resolve`);
            }}
          >
            Promote to Data Product
          </Button>
        )}
        {p && (
          <LinkButton variant="primary" to={`/products/${asset.id}/resolve`}>
            Continue: Resolve →
          </LinkButton>
        )}
      </ActionBar>
    </>
  );
}

function NotGoverned({ asset }: { asset: Asset }) {
  return (
    <div className="px-6">
      <EmptyState title={`${asset.name} isn't a Data Product yet`}>
        Stages 2–6 start once it's promoted. <Link to={`/products/${asset.id}/classify`}>Go to stage 1, Classify</Link>
      </EmptyState>
    </div>
  );
}

/* ---------------- Shared action bar ---------------- */

export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto flex flex-wrap items-center gap-2.5 border-t border-line bg-white/95 px-6 py-3.5 backdrop-blur">
      {children}
    </div>
  );
}

/* ---------------- Reference tabs ---------------- */

function SchemaTab({ asset, p }: { asset: Asset; p?: Product }) {
  const terms = useStore((s) => s.terms);
  return (
    <div className="px-6 pb-6">
      <div className="overflow-x-auto">
        <table className={TABLE + ' min-w-[700px]'}>
          <thead>
            <tr>
              <th scope="col" className={TH} style={{ width: '30%' }}>Column</th>
              <th scope="col" className={TH} style={{ width: '20%' }}>Type</th>
              <th scope="col" className={TH} style={{ width: '30%' }}>Business term</th>
              <th scope="col" className={TH} style={{ width: '20%' }}>Kind</th>
            </tr>
          </thead>
          <tbody>
            {asset.columns.map((c) => {
              const m = p?.columnMap[c.name];
              const term = m && terms.find((t) => t.id === m.termId);
              return (
                <tr key={c.name}>
                  <td className={TD}><span className="mono text-xs">{c.name}</span></td>
                  <td className={TD}><span className="mono text-xs text-muted">{c.type}</span></td>
                  <td className={TD}>{term ? <Chip tone="ok">{term.name}</Chip> : <span className="text-xs text-muted">Not mapped</span>}</td>
                  <td className={TD}><span className="text-xs text-muted">{c.technical ? 'Technical (load/audit)' : 'Business'}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function QualityTab({ asset, p }: { asset: Asset; p?: Product }) {
  const rules = p?.dqRules || p?.approved?.snapshot.dqRules;
  return (
    <div className="flex flex-col gap-4 px-6 pb-6">
      {asset.dq ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
          <Card className="flex flex-col gap-1 border-emerald-200 bg-emerald-50 px-4 py-3.5"><Label>Passing</Label><span className="text-2xl font-extrabold text-emerald-700">{asset.dq.score}%</span></Card>
          <Card className="flex flex-col gap-1 px-4 py-3.5"><Label>Rules</Label><span className="text-2xl font-extrabold">{asset.dq.rules}</span></Card>
          <Card className="flex flex-col gap-1 px-4 py-3.5"><Label>Open issues</Label><span className="text-2xl font-extrabold">{asset.dq.openIssues}</span></Card>
          <Card className="flex flex-col gap-1 px-4 py-3.5"><Label>Last run</Label><span className="text-lg font-bold">{asset.dq.lastRun}</span></Card>
        </div>
      ) : (
        <EmptyState title="Data quality service not connected for this asset">
          Scores and rule results appear here once the existing DQ service reports on it. Nothing is shown rather than guessing.
        </EmptyState>
      )}
      <Card className="flex flex-col gap-2 p-4">
        <Label>Business quality requirement (from stage 3)</Label>
        <p className="m-0 text-[13px] leading-5">{rules || <span className="text-muted">Not written yet.</span>}</p>
        <p className="m-0 text-xs text-muted">This is the requirement in business words. Configured rules and their results come from the DQ service, and are shown separately above.</p>
      </Card>
    </div>
  );
}

function LineageTab({ asset }: { asset: Asset }) {
  if (!asset.lineage)
    return (
      <div className="px-6 pb-6">
        <EmptyState title="Lineage not available for this asset">The lineage service hasn't reported on it yet.</EmptyState>
      </div>
    );
  return (
    <div className="px-6 pb-6">
      <Card className="flex flex-wrap items-center gap-3 p-5">
        <div className="flex flex-col gap-2">
          <Label>Upstream</Label>
          {asset.lineage.upstream.map((u) => <span key={u} className="rounded-lg border border-line px-3 py-1.5 text-xs">{u}</span>)}
        </div>
        <span aria-hidden="true" className="text-slate-400">→</span>
        <div className="flex flex-col gap-2">
          <Label>This asset</Label>
          <span className="mono rounded-lg border border-brand-600 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800">{asset.name}</span>
        </div>
        <span aria-hidden="true" className="text-slate-400">→</span>
        <div className="flex flex-col gap-2">
          <Label>Downstream</Label>
          {asset.lineage.downstream.map((u) => <span key={u} className="rounded-lg border border-line px-3 py-1.5 text-xs">{u}</span>)}
        </div>
      </Card>
      <p className="mt-2 text-xs text-muted">Data lineage (how data flows) is kept separate from metadata provenance (where each description came from).</p>
    </div>
  );
}

function HistoryTab({ asset }: { asset: Asset }) {
  const audit = useStore((s) => s.audit);
  const events = audit.filter((e) => e.assetId === asset.id);
  return (
    <div className="px-6 pb-6">
      {events.length === 0 ? (
        <EmptyState title="No history yet" />
      ) : (
        <div className="overflow-x-auto">
          <table className={TABLE + ' min-w-[760px]'}>
            <thead>
              <tr>
                <th scope="col" className={TH} style={{ width: '16%' }}>Time</th>
                <th scope="col" className={TH} style={{ width: '16%' }}>User</th>
                <th scope="col" className={TH} style={{ width: '56%' }}>What happened</th>
                <th scope="col" className={TH} style={{ width: '12%' }}>Version</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td className={TD}><span className="mono text-xs">{e.at}</span></td>
                  <td className={TD + ' text-xs'}>{e.by}</td>
                  <td className={TD}>{e.detail}</td>
                  <td className={TD}><span className="mono text-[11px]">{e.version ?? '—'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">
        The same events appear in the <Link to="/audit">Audit log</Link>, across all assets.
      </p>
    </div>
  );
}

function NotFoundAsset({ id }: { id?: string }) {
  return (
    <>
      <Topbar crumbs={[{ label: 'Govern' }, { label: 'Data Products', to: '/products' }, { label: id ?? 'Unknown' }]} />
      <PageBody>
        <EmptyState title={`No asset called ${id}`}>
          <Link to="/products">Back to Data Products</Link>
        </EmptyState>
      </PageBody>
    </>
  );
}
