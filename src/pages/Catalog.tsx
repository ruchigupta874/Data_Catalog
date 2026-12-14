import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useStore, type PromoteResult } from '../store/store';
import { PageBody, Topbar } from '../components/layout/AppShell';
import { Banner, Button, Card, Chip, Dialog, FilterChip, INPUT, Label, LinkButton, PageTitle, SourceTag, TABLE, TD, TH } from '../components/ui';
import { GovTypeChip, govTypeSourceLabel } from '../components/governance';
import type { GovernanceType, PhysicalType } from '../domain/types';
import { can } from '../domain/permissions';
import { completeness } from '../domain/completeness';
import { cn } from '../lib/cn';

type Filter = 'all' | 'new' | 'unclassified' | 'products' | 'other';
const GOV_TYPES: GovernanceType[] = ['Data Product', 'Reporting Asset', 'Reference Data', 'Master Data', 'Analytical Model', 'Visualization'];

export function Catalog() {
  const assets = useStore((s) => s.assets);
  const products = useStore((s) => s.products);
  const role = useStore((s) => s.role);
  const promote = useStore((s) => s.promote);
  const toast = useStore((s) => s.toast);
  const remind = useStore((s) => s.remindOwners);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const filter = (params.get('filter') as Filter) || 'all';
  const q = params.get('q') ?? '';
  const [ptype, setPtype] = useState<PhysicalType | ''>('');
  const [selected, setSelected] = useState<string[]>([]);
  const [promoteIds, setPromoteIds] = useState<string[] | null>(null);
  const [result, setResult] = useState<PromoteResult | null>(null);
  const canPromote = can(role, 'promote');

  const setFilter = (f: Filter) => {
    const next = new URLSearchParams(params);
    if (f === 'all') next.delete('filter');
    else next.set('filter', f);
    setParams(next);
  };

  const rows = useMemo(
    () =>
      assets.filter((a) => {
        if (filter === 'new' && !a.isNew) return false;
        if (filter === 'unclassified' && a.governanceType) return false;
        if (filter === 'products' && a.governanceType !== 'Data Product') return false;
        if (filter === 'other' && (!a.governanceType || a.governanceType === 'Data Product')) return false;
        if (ptype && a.physicalType !== ptype) return false;
        if (q && !`${a.name} ${a.path}`.toLowerCase().includes(q.toLowerCase())) return false;
        return true;
      }),
    [assets, filter, ptype, q],
  );

  const count = (f: Filter) =>
    assets.filter((a) =>
      f === 'new' ? a.isNew : f === 'unclassified' ? !a.governanceType : f === 'products' ? a.governanceType === 'Data Product' : f === 'other' ? a.governanceType && a.governanceType !== 'Data Product' : true,
    ).length;

  const ptypes = useMemo(() => {
    const m = new Map<string, number>();
    assets.forEach((a) => m.set(a.physicalType, (m.get(a.physicalType) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [assets]);

  const dpPct = useMemo(() => {
    const ps = Object.values(products);
    if (!ps.length) return 0;
    return Math.round(ps.reduce((n, p) => n + completeness(p).pct, 0) / ps.length);
  }, [products]);

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allVisibleSelected = rows.length > 0 && rows.every((r) => selected.includes(r.id));

  return (
    <>
      <Topbar crumbs={[{ label: 'Explore' }, { label: 'Catalog' }]} />
      <PageBody className="pb-28">
        <PageTitle title="Catalog" subtitle="Every registered technical asset, governed or not. The single technical source of truth." />

        {result && (
          <Banner
            tone="ok"
            title={`${result.promoted.length} promoted${result.skipped.length ? `, ${result.skipped.length} skipped` : ''}`}
            actions={
              <>
                <LinkButton size="sm" variant="ok" to="/products">
                  Open Data Products
                </LinkButton>
                {result.promoted[0] && products[result.promoted[0]] && (
                  <LinkButton size="sm" to={`/products/${result.promoted[0]}`}>
                    Continue with {result.promoted[0]}
                  </LinkButton>
                )}
                <Button size="sm" variant="ghost" onClick={() => setResult(null)}>
                  Dismiss
                </Button>
              </>
            }
          >
            Stage 1 Classify is done for {result.promoted.join(', ') || 'none'}.
            {result.skipped.map((s) => (
              <div key={s.id} className="font-semibold text-amber-800">
                Skipped {s.id}: {s.reason}.
              </div>
            ))}
          </Banner>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-3">
          <Card className="flex flex-col gap-1.5 px-4 py-3.5">
            <Label>Total assets</Label>
            <span className="text-2xl font-extrabold">{assets.length}</span>
            <span className="text-xs text-muted">{count('new')} new since yesterday</span>
          </Card>
          <Card className="flex flex-col gap-2 px-4 py-3.5">
            <Label>Physical types</Label>
            <span className="flex flex-wrap gap-1.5">
              {ptypes.map(([t, n]) => (
                <button key={t} type="button" onClick={() => setPtype((p) => (p === t ? '' : (t as PhysicalType)))} className={cn('mono inline-flex h-[22px] items-center rounded-md border px-2 text-[11px] font-semibold', ptype === t ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-2')}>
                  {t} {n}
                </button>
              ))}
            </span>
          </Card>
          <Card className="flex flex-col gap-2 px-4 py-3.5">
            <Label>Governance types</Label>
            <span className="flex flex-wrap gap-1.5">
              <Chip tone="brand">Data Product {count('products')}</Chip>
              <Chip>Other {count('other')}</Chip>
              <Chip tone="warn">Not classified {count('unclassified')}</Chip>
            </span>
          </Card>
          <Card className="flex flex-col gap-1.5 px-4 py-3.5">
            <Label>Avg completeness</Label>
            <span className="text-2xl font-extrabold text-brand-800">{dpPct}%</span>
            <span className="text-xs text-muted">Data Products only</span>
          </Card>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>All {count('all')}</FilterChip>
          <FilterChip active={filter === 'new'} onClick={() => setFilter('new')}>New {count('new')}</FilterChip>
          <FilterChip active={filter === 'unclassified'} onClick={() => setFilter('unclassified')}>Not classified {count('unclassified')}</FilterChip>
          <FilterChip active={filter === 'products'} onClick={() => setFilter('products')}>Data Products {count('products')}</FilterChip>
          <FilterChip active={filter === 'other'} onClick={() => setFilter('other')}>Other types {count('other')}</FilterChip>
          <span className="flex-1" />
          {q && (
            <Chip tone="brand">
              Search: "{q}"
              <button type="button" aria-label="Clear search" onClick={() => setParams((p) => { p.delete('q'); return p; })}>×</button>
            </Chip>
          )}
          {ptype && (
            <Chip tone="brand">
              Physical type: {ptype}
              <button type="button" aria-label="Clear physical type filter" onClick={() => setPtype('')}>×</button>
            </Chip>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className={TABLE + ' min-w-[980px]'}>
            <thead>
              <tr>
                <th scope="col" className={TH} style={{ width: '4%' }}>
                  <input
                    type="checkbox"
                    aria-label="Select all visible"
                    checked={allVisibleSelected}
                    onChange={() => setSelected(allVisibleSelected ? [] : rows.map((r) => r.id))}
                  />
                </th>
                <th scope="col" className={TH} style={{ width: '28%' }}>Asset</th>
                <th scope="col" className={TH} style={{ width: '7%' }}>Source</th>
                <th scope="col" className={TH} style={{ width: '10%' }}>Physical type</th>
                <th scope="col" className={TH} style={{ width: '19%' }}>Governance type</th>
                <th scope="col" className={TH} style={{ width: '10%' }}>Updated</th>
                <th scope="col" className={TH} style={{ width: '11%' }}>Completeness</th>
                <th scope="col" className={TH} style={{ width: '11%' }}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const p = products[a.id];
                const sel = selected.includes(a.id);
                return (
                  <tr key={a.id} className={sel ? 'bg-[#F8F9FF]' : undefined}>
                    <td className={TD}>
                      <input type="checkbox" aria-label={`Select ${a.name}`} checked={sel} onChange={() => toggle(a.id)} />
                    </td>
                    <td className={TD}>
                      <div className="flex flex-col gap-0.5">
                        <span className="flex items-center gap-2">
                          <span className="mono text-xs font-bold">{a.name}</span>
                          {a.isNew && <Chip tone="brand" className="h-[18px] px-1.5 text-[10px]">New</Chip>}
                        </span>
                        <span className="mono truncate text-[11px] text-muted">{a.path}</span>
                      </div>
                    </td>
                    <td className={TD}><SourceTag id={a.source} /></td>
                    <td className={TD}>
                      <span className="mono inline-flex h-[22px] items-center rounded-md border border-line px-2 text-[11px] font-semibold">{a.physicalType}</span>
                    </td>
                    <td className={TD}>
                      <div className="flex flex-col items-start gap-1">
                        <GovTypeChip asset={a} />
                        <span className="text-[11px] text-muted">{govTypeSourceLabel(a)}</span>
                      </div>
                    </td>
                    <td className={TD + ' text-xs text-muted'}>{a.updatedAgo}</td>
                    <td className={TD + ' text-xs'}>
                      {p ? <b className={completeness(p).pct < 50 ? 'text-amber-800' : ''}>{completeness(p).pct}%</b> : <span className="text-muted">{a.governanceType ? 'Not scored' : 'N/A'}</span>}
                    </td>
                    <td className={TD + ' text-right'}>
                      {!a.governanceType && canPromote ? (
                        <Button size="sm" onClick={() => setPromoteIds([a.id])}>Promote</Button>
                      ) : p ? (
                        <LinkButton size="sm" to={`/products/${a.id}`}>Open</LinkButton>
                      ) : (
                        <Button size="sm" onClick={() => toast(`${a.name} is ${a.governanceType ? `a ${a.governanceType}` : 'not classified'}; only Data Products have a governance workspace in release 1.`, 'info')}>
                          Details
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td className={TD + ' py-10 text-center text-muted'} colSpan={8}>
                    No assets match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="m-0 text-xs text-muted">
          Showing {rows.length} of {assets.length} assets. Physical type comes from registration; governance type is set by a person or taken from a source catalog.
        </p>
      </PageBody>

      {selected.length > 0 && (
        <div className="sticky bottom-4 z-20 mx-6 -mt-24 mb-6 flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-2xl bg-navy-900 px-4 py-3 text-white shadow-[0_14px_34px_rgba(15,27,61,.28)]" role="toolbar" aria-label="Bulk actions">
          <span className="flex size-7 items-center justify-center rounded-full bg-brand-600 text-[13px] font-extrabold">{selected.length}</span>
          <span className="flex min-w-[220px] flex-1 flex-col">
            <b className="text-sm">{selected.length} selected</b>
            <span className="truncate text-xs text-navy-200">{selected.join(', ')}</span>
          </span>
          {canPromote && (
            <Button size="sm" variant="primary" onClick={() => setPromoteIds(selected)}>
              Promote to…
            </Button>
          )}
          <Button size="sm" className="border-navy-700 bg-navy-800 text-white hover:bg-navy-700" onClick={() => toast('Assigning stewards in bulk is planned for the next round.', 'info')}>
            Assign steward
          </Button>
          <Button
            size="sm"
            className="border-navy-700 bg-navy-800 text-white hover:bg-navy-700"
            onClick={() => {
              remind(selected);
              toast(`Reminder sent to the owners of ${selected.length} asset${selected.length > 1 ? 's' : ''}.`);
            }}
          >
            Remind owners
          </Button>
          <Button size="sm" aria-label="Clear selection" className="border-navy-700 bg-navy-800 text-white hover:bg-navy-700" onClick={() => setSelected([])}>
            ×
          </Button>
        </div>
      )}

      {promoteIds && (
        <PromoteDialog
          ids={promoteIds}
          onClose={() => setPromoteIds(null)}
          onConfirm={(type) => {
            const r = promote(promoteIds, type);
            setResult(r);
            setSelected([]);
            setPromoteIds(null);
            if (promoteIds.length === 1 && r.promoted.length === 1 && type === 'Data Product') navigate(`/products/${r.promoted[0]}/resolve`);
          }}
        />
      )}
    </>
  );
}

function PromoteDialog({ ids, onClose, onConfirm }: { ids: string[]; onClose: () => void; onConfirm: (t: GovernanceType) => void }) {
  const assets = useStore((s) => s.assets);
  const [type, setType] = useState<GovernanceType>('Data Product');
  const items = ids.map((id) => assets.find((a) => a.id === id)!).filter(Boolean);
  const ready = items.filter((a) => !a.governanceType);
  return (
    <Dialog
      title={`Promote ${ids.length} asset${ids.length > 1 ? 's' : ''} to a governance type`}
      onClose={onClose}
      width={620}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={ready.length === 0} onClick={() => onConfirm(type)}>
            Promote {ready.length} asset{ready.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <fieldset className="m-0 grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-2 border-0 p-0">
          <legend className="sr-only">Governance type</legend>
          {GOV_TYPES.map((t) => (
            <label key={t} className={cn('flex cursor-pointer items-start gap-2.5 rounded-[10px] border px-3 py-2.5 text-[13px]', type === t ? 'border-2 border-brand-600 bg-[#F8F9FF] px-[11px] py-[9px]' : 'border-line')}>
              <input type="radio" name="gt" checked={type === t} onChange={() => setType(t)} className="mt-0.5" />
              <span>
                <b>{t}</b>
                <br />
                <span className="text-xs text-muted">{t === 'Data Product' ? '9 required fields · 6-stage workflow' : 'No required fields yet'}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="rounded-[10px] border border-line bg-slate-50 px-3.5 py-3 text-[13px] leading-[19px] text-ink-2">
          <b className="text-ink">What happens: </b>
          {type === 'Data Product'
            ? 'each asset becomes a Data Product with an empty Draft v1 and enters the 6-stage workflow. Nothing is approved or published.'
            : `each asset is tagged ${type}. Only Data Products need required fields and certification in release 1.`}
        </div>
        <div className="flex flex-col gap-1.5">
          {items.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-2 text-[13px]">
              {a.governanceType ? <Chip tone="warn">Will skip</Chip> : <Chip tone="ok">Ready</Chip>}
              <span className="mono text-xs">{a.name}</span>
              {a.governanceType && <span className="text-xs text-muted">already {a.governanceType}, {govTypeSourceLabel(a).toLowerCase()}</span>}
            </div>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-[13px] font-semibold">
          Steward
          <select className={INPUT} defaultValue="Sarah Chen">
            <option>Sarah Chen (you)</option>
          </select>
        </label>
      </div>
    </Dialog>
  );
}

export function CatalogLink({ id }: { id: string }) {
  return (
    <Link to={`/products/${id}`} className="mono text-xs font-bold text-ink no-underline hover:text-brand-700">
      {id}
    </Link>
  );
}
