import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useStore } from '../store/store';
import { PageBody, Topbar } from '../components/layout/AppShell';
import { Button, Card, Chip, EmptyState, Label, SourceTag } from '../components/ui';
import { IconSearch } from '../components/icons';
import type { Product } from '../domain/types';
import { sourceName } from '../domain/sources';
import { cn } from '../lib/cn';

const DOMAINS = ['All domains', 'Finance', 'Risk', 'Customer', 'Procurement'];

/** Only approved, published versions are visible here, never drafts. */
function published(products: Record<string, Product>) {
  return Object.values(products).filter((p) => p.approved && p.marketplace.publishedVersion === p.approved.version);
}

export function Discover() {
  const products = useStore((s) => s.products);
  const assets = useStore((s) => s.assets);
  const terms = useStore((s) => s.terms);
  const toast = useStore((s) => s.toast);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [domain, setDomain] = useState('All domains');

  const list = useMemo(() => {
    return published(products).filter((p) => {
      const g = p.approved!.snapshot.golden;
      if (domain !== 'All domains' && g.domain.value !== domain) return false;
      if (!q.trim()) return true;
      const termNames = p.approved!.snapshot.terms.map((t) => terms.find((x) => x.id === t)?.name ?? '').join(' ');
      return `${g.businessName.value} ${g.description.value} ${p.assetId} ${termNames}`.toLowerCase().includes(q.trim().toLowerCase());
    });
  }, [products, domain, q, terms]);

  const selectedId = params.get('asset');
  const selected = list.find((p) => p.assetId === selectedId) ?? list[0];
  const select = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('asset', id);
    setParams(next, { replace: true });
  };

  return (
    <>
      <Topbar crumbs={[{ label: 'Explore' }, { label: 'Discover' }]} />
      <PageBody>
        <div className="flex flex-col gap-3.5 rounded-[14px] bg-navy-900 p-6 text-white">
          <h1 className="m-0 text-2xl font-extrabold">Find trusted data</h1>
          <label className="flex h-12 max-w-[760px] items-center gap-2.5 rounded-[10px] bg-white px-3.5 text-muted">
            <IconSearch size={18} />
            <input
              aria-label="Search approved data"
              placeholder="Search by business name, description or glossary term, e.g. loan repayments"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-ink outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {DOMAINS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={domain === d}
                onClick={() => setDomain(d)}
                className={cn('h-8 rounded-full border px-3 text-xs font-semibold', domain === d ? 'border-white bg-white text-navy-900' : 'border-navy-700 bg-transparent text-navy-200 hover:text-white')}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-start gap-[18px]">
          <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-2.5">
            <span className="text-[13px] text-muted">
              <b className="text-ink">
                {list.length} result{list.length === 1 ? '' : 's'}
              </b>{' '}
              · approved and published only
            </span>
            {list.map((p) => {
              const g = p.approved!.snapshot.golden;
              const asset = assets.find((a) => a.id === p.assetId);
              const active = selected?.assetId === p.assetId;
              return (
                <button
                  key={p.assetId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => select(p.assetId)}
                  className={cn('flex flex-col gap-2 rounded-xl border bg-white p-4 text-left', active ? 'border-2 border-brand-600 p-[15px] shadow-[0_6px_18px_rgba(79,70,229,.12)]' : 'border-line hover:border-brand-200')}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <b className="text-base">{g.businessName.value}</b>
                    <Chip tone="ok">Certified</Chip>
                  </span>
                  <span className="mono text-[11px] text-muted">
                    {p.assetId} · {asset ? sourceName(asset.source) : ''}
                  </span>
                  <span className="line-clamp-3 text-[13px] leading-[19px] text-ink-2">{g.description.value}</span>
                  <span className="flex flex-wrap gap-1.5">
                    <Chip>{g.domain.value}</Chip>
                    <Chip>{g.refreshFrequency.value}</Chip>
                    {asset?.dq ? <Chip tone="ok">DQ {asset.dq.score}%</Chip> : <Chip tone="dash">DQ not connected</Chip>}
                  </span>
                </button>
              );
            })}
            {list.length === 0 && <EmptyState title="No approved data matches">Try another word or domain. Drafts and changes in review never show here.</EmptyState>}
          </div>

          {selected && <Detail p={selected} onRequest={() => toast(`Access request sent to ${selected.approved!.snapshot.golden.owner.value}.`)} />}
        </div>
      </PageBody>
    </>
  );
}

function Detail({ p, onRequest }: { p: Product; onRequest: () => void }) {
  const assets = useStore((s) => s.assets);
  const terms = useStore((s) => s.terms);
  const role = useStore((s) => s.role);
  const a = p.approved!;
  const g = a.snapshot.golden;
  const asset = assets.find((x) => x.id === p.assetId)!;
  const facts: [string, string][] = [
    ['Owner', g.owner.value],
    ['Steward', g.steward.value],
    ['Domain', g.domain.value],
    ['Classification', g.classification.value],
    ['Refreshed', g.refreshFrequency.value],
    ['Certified', `v${a.version} · ${a.at}`],
  ];
  return (
    <Card className="flex min-w-0 flex-[999_1_560px] flex-col gap-[18px] p-[22px]">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 text-[22px] leading-[30px] font-extrabold">{g.businessName.value}</h2>
          <Chip tone="ok">Certified v{a.version}</Chip>
        </div>
        <span className="mono text-[11px] text-muted">{asset.path}</span>
      </div>
      <p className="m-0 text-sm leading-[21px] text-ink-2">{g.description.value}</p>

      <div className="flex flex-col gap-2.5">
        <Label>About this data</Label>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
          {facts.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5">
              <span className="text-xs text-muted">{k}</span>
              <b className="text-[13px]">{v}</b>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <Label>Data quality</Label>
        {asset.dq ? (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2.5">
            <div className="flex flex-col rounded-[10px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
              <span className="text-[22px] leading-7 font-extrabold text-emerald-700">{asset.dq.score}%</span>
              <span className="text-xs text-muted">Passing</span>
            </div>
            <div className="flex flex-col rounded-[10px] border border-line bg-slate-50 px-3.5 py-2.5">
              <span className="text-[22px] leading-7 font-extrabold">{asset.dq.rules}</span>
              <span className="text-xs text-muted">Rules</span>
            </div>
            <div className="flex flex-col rounded-[10px] border border-line bg-slate-50 px-3.5 py-2.5">
              <span className="text-[22px] leading-7 font-extrabold">{asset.dq.openIssues}</span>
              <span className="text-xs text-muted">Open issues</span>
            </div>
            <div className="flex flex-col rounded-[10px] border border-line bg-slate-50 px-3.5 py-2.5">
              <span className="text-[15px] leading-7 font-bold">{asset.dq.lastRun}</span>
              <span className="text-xs text-muted">Last run</span>
            </div>
          </div>
        ) : (
          <span className="text-[13px] text-muted">The data quality service isn't connected for this asset yet, so no score is shown.</span>
        )}
        <p className="m-0 text-[13px] leading-[19px] text-ink-2">
          <b>In plain words:</b> {a.snapshot.dqRules}
        </p>
      </div>

      {asset.lineage && (
        <div className="flex flex-col gap-2.5">
          <Label>Where it comes from and where it goes</Label>
          <div className="flex flex-wrap items-center gap-2">
            {asset.lineage.upstream.map((u) => (
              <span key={u} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-xs">
                {u.includes('Kafka') && <SourceTag id="KF" />}
                {u}
              </span>
            ))}
            <span aria-hidden="true" className="text-slate-400">→</span>
            <span className="inline-flex min-h-8 items-center rounded-lg border border-brand-600 bg-brand-50 px-2.5 text-xs font-bold text-brand-800">{g.businessName.value}</span>
            <span aria-hidden="true" className="text-slate-400">→</span>
            {asset.lineage.downstream.map((u) => (
              <span key={u} className="inline-flex min-h-8 items-center rounded-lg border border-line bg-white px-2.5 text-xs">
                {u}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <Label>Glossary terms</Label>
        <div className="flex flex-wrap gap-1.5">
          {a.snapshot.terms.map((id) => {
            const t = terms.find((x) => x.id === id);
            return (
              <Link key={id} to={`/glossary?term=${id}`} title={t?.definition} className="inline-flex h-[22px] items-center rounded-md border border-brand-200 bg-brand-50 px-2 text-xs font-semibold text-brand-800 no-underline hover:bg-brand-100">
                {t?.name ?? id}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
        <span className="min-w-[240px] flex-1 text-[13px] text-muted">
          Access: {p.marketplace.accessPolicy}. {role === 'viewer' ? "You're not in this group yet." : ''}
        </span>
        <Button onClick={() => onRequest()}>Ask the owner</Button>
        <Button variant="primary" onClick={onRequest}>
          Request access
        </Button>
      </div>
    </Card>
  );
}
