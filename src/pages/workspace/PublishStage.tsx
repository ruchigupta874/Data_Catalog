import { useState, type ReactNode } from 'react';
import { useStore } from '../../store/store';
import { AssumptionChip, Banner, Button, Card, Chip, EmptyState, INPUT, LinkButton, SourceTag } from '../../components/ui';
import { IconCheck } from '../../components/icons';
import { ActionBar } from './Workspace';
import type { Asset, Product, SyncTarget, SyncTargetId } from '../../domain/types';
import { sourceName } from '../../domain/sources';
import { syncSummary, isLive } from '../../domain/stages';
import { can } from '../../domain/permissions';
import { ACCESS_POLICIES } from '../../data/seed';
import { cn } from '../../lib/cn';

export function PublishStage({ asset, p }: { asset: Asset; p: Product }) {
  const role = useStore((s) => s.role);
  const requestSync = useStore((s) => s.requestSync);
  const retrySync = useStore((s) => s.retrySync);
  const setPolicy = useStore((s) => s.setAccessPolicy);
  const publish = useStore((s) => s.publishToMarketplace);
  const toast = useStore((s) => s.toast);
  const notRequested = p.sync.filter((t) => t.status === 'not_requested').map((t) => t.id);
  const [chosen, setChosen] = useState<SyncTargetId[]>(notRequested);

  if (!p.approved)
    return (
      <div className="px-6 pb-6">
        <EmptyState title="Nothing approved yet">Write-back and Marketplace publishing start once a version is approved in stage 5.</EmptyState>
      </div>
    );

  const a = p.approved;
  const allowed = can(role, 'syncAndPublish');
  const sync = syncSummary(p);
  const published = p.marketplace.publishedVersion === a.version;
  const live = isLive(p);
  const justApproved = a.at.startsWith('Today');

  return (
    <>
      <div className="flex flex-col gap-4 px-6 pb-6">
        {justApproved && !live && (
          <Banner tone="ok" title={`v${a.version} approved ${a.at.replace('Today ', 'at ')} by ${a.by}`}>
            It's now the governed version of this asset. The steward has been notified.
          </Banner>
        )}
        {p.draft && (
          <Banner tone="info" title={`Draft v${p.draft.version} in progress`}>
            This stage shows the live v{a.version}. The new draft gets its own write-back and publishing once it's approved.
          </Banner>
        )}
        {!allowed && (
          <Banner tone="info" title="Read-only">
            Write-back and publishing are done by the Data Owner or a Platform Admin.
          </Banner>
        )}

        <Card className="flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold tracking-wider text-brand-600 uppercase">Stage 6 of 6</span>
            <h2 className="m-0 text-[17px] font-bold">Share the approved version</h2>
            <p className="m-0 text-[13px] text-muted">Two separate decisions. A failed sync never changes the approved version.</p>
          </div>

          <div className="flex flex-wrap items-start gap-4">
            <section className="flex min-w-0 flex-[1_1_420px] flex-col gap-2.5" aria-labelledby="pa">
              <div className="flex flex-wrap items-center gap-2">
                <SubStep>A</SubStep>
                <b id="pa" className="text-sm">Write back to catalogs</b>
                {sync.requested.length === 0 ? (
                  <Chip tone="dash">Not requested</Chip>
                ) : sync.running ? (
                  <Chip tone="info">Syncing…</Chip>
                ) : sync.failed.length ? (
                  <Chip tone="warn">
                    {sync.succeeded.length} of {sync.requested.length} synced
                  </Chip>
                ) : (
                  <Chip tone="ok">All synced</Chip>
                )}
              </div>
              {p.sync.map((t) => (
                <TargetCard
                  key={t.id}
                  t={t}
                  version={a.version}
                  allowed={allowed}
                  checked={chosen.includes(t.id)}
                  onCheck={(v) => setChosen((c) => (v ? [...c, t.id] : c.filter((x) => x !== t.id)))}
                  onRetry={() => retrySync(asset.id, t.id)}
                />
              ))}
              {allowed && notRequested.length > 0 && (
                <Button
                  variant="primary"
                  className="self-start"
                  disabled={chosen.filter((c) => notRequested.includes(c)).length === 0}
                  onClick={() => requestSync(asset.id, chosen.filter((c) => notRequested.includes(c)))}
                >
                  Send approved v{a.version} to {chosen.filter((c) => notRequested.includes(c)).length} catalog{chosen.length === 1 ? '' : 's'}
                </Button>
              )}
            </section>

            <section className="flex min-w-0 flex-[1_1_340px] flex-col gap-2.5" aria-labelledby="pb">
              <div className="flex flex-wrap items-center gap-2">
                <SubStep>B</SubStep>
                <b id="pb" className="text-sm">Publish to Marketplace</b>
                {published ? <Chip tone="ok">Published v{a.version}</Chip> : p.marketplace.accessPolicy ? <Chip tone="info">Eligible</Chip> : <Chip tone="warn">Needs an access policy</Chip>}
                <AssumptionChip />
              </div>
              <Card className="flex flex-col gap-3 px-3.5 py-3">
                <Check ok>An approved version exists (v{a.version})</Check>
                <Check ok={!!p.marketplace.accessPolicy}>
                  <span className="flex flex-col gap-1.5">
                    Access policy
                    {allowed && !published ? (
                      <select aria-label="Access policy" className={INPUT + ' py-1.5'} value={p.marketplace.accessPolicy ?? ''} onChange={(e) => setPolicy(asset.id, e.target.value)}>
                        <option value="" disabled>
                          Choose who can request access…
                        </option>
                        {ACCESS_POLICIES.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    ) : (
                      <b>{p.marketplace.accessPolicy ?? 'Not set'}</b>
                    )}
                  </span>
                </Check>
                <div className="flex flex-col gap-1 rounded-[10px] border border-line bg-slate-50 p-3">
                  <span className="text-[11px] font-bold tracking-wider text-muted uppercase">Business users will see</span>
                  <span className="flex flex-wrap items-center gap-2">
                    <b className="text-sm">{a.snapshot.golden.businessName.value}</b>
                    <Chip tone="ok">Certified v{a.version}</Chip>
                  </span>
                  <span className="text-xs text-muted">Later drafts stay hidden until approved and published.</span>
                </div>
                {published ? (
                  <LinkButton variant="ok" className="self-start" to={`/discover?asset=${asset.id}`}>
                    View in Discover
                  </LinkButton>
                ) : (
                  allowed && (
                    <Button
                      variant="primary"
                      className="self-start"
                      disabled={!p.marketplace.accessPolicy}
                      onClick={() => {
                        publish(asset.id);
                        toast(`${a.snapshot.golden.businessName.value} v${a.version} is now in the Marketplace.`);
                      }}
                    >
                      Publish v{a.version} to Marketplace
                    </Button>
                  )
                )}
                {!p.marketplace.accessPolicy && !published && <span className="text-xs text-muted">Publishing stays disabled until an access policy is set.</span>}
              </Card>
            </section>
          </div>
        </Card>
      </div>

      <ActionBar>
        <LinkButton to={`/products/${asset.id}/review`}>← Back: Review</LinkButton>
        <span className="flex-1 text-[13px] text-muted">
          {live ? `Done: v${a.version} is synced and published.` : 'Stage 6 completes when every requested catalog is synced and the version is published.'}
        </span>
        {published && (
          <LinkButton variant="primary" to={`/discover?asset=${asset.id}`}>
            View in Discover →
          </LinkButton>
        )}
      </ActionBar>
    </>
  );
}

function TargetCard({ t, version, allowed, checked, onCheck, onRetry }: { t: SyncTarget; version: number; allowed: boolean; checked: boolean; onCheck: (v: boolean) => void; onRetry: () => void }) {
  const bad = t.status === 'failed' || t.status === 'partial';
  return (
    <div className={cn('flex flex-col gap-1.5 rounded-[10px] border bg-white px-3.5 py-3', bad && 'border-amber-300 bg-[#FFFDF5]', t.status === 'unavailable' && 'bg-slate-50')}>
      <div className="flex items-center gap-2">
        {t.status === 'not_requested' && allowed && <input type="checkbox" aria-label={`Send to ${sourceName(t.id)}`} checked={checked} onChange={(e) => onCheck(e.target.checked)} />}
        <SourceTag id={t.id} />
        <b className="text-[13px]">{sourceName(t.id)}</b>
        <span className="ml-auto">
          {t.status === 'succeeded' && <Chip tone="ok">Succeeded</Chip>}
          {t.status === 'partial' && <Chip tone="warn">Partial</Chip>}
          {t.status === 'failed' && <Chip tone="err">Failed</Chip>}
          {t.status === 'running' && <Chip tone="info">Running…</Chip>}
          {t.status === 'not_requested' && <Chip tone="dash">Not requested</Chip>}
          {t.status === 'unavailable' && <Chip tone="dash">Not available</Chip>}
        </span>
      </div>
      {t.status === 'unavailable' && <span className="text-xs text-muted">Read-only connector. Approved values can't be written back.</span>}
      {(t.status === 'succeeded' || bad) && (
        <span className="text-xs text-muted">
          {t.written ?? 0} of 9 fields written{t.at ? ` · ${t.at}` : ''} · v{version}
        </span>
      )}
      {bad && t.errors && (
        <ul className="m-0 pl-[18px] text-xs leading-[18px] text-red-700">
          {t.errors.map((e) => (
            <li key={e.field}>
              <b>{e.field}:</b> {e.message}
            </li>
          ))}
        </ul>
      )}
      {bad && allowed && (
        <Button size="sm" variant="primary" className="self-start" onClick={onRetry}>
          Retry {t.status === 'partial' ? `${9 - (t.written ?? 0)} fields` : 'sync'}
        </Button>
      )}
    </div>
  );
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-[13px] leading-[19px]">
      <span className={cn('mt-px flex size-[18px] shrink-0 items-center justify-center rounded-full', ok ? 'bg-emerald-700 text-white' : 'border-2 border-line-strong')}>
        {ok && <IconCheck size={10} strokeWidth={3.5} />}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  );
}

function SubStep({ children }: { children: string }) {
  return <span className="inline-flex size-[22px] items-center justify-center rounded-md bg-navy-900 text-[11px] font-bold text-white">{children}</span>;
}
