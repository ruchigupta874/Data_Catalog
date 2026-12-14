import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { termLinks, useStore } from '../store/store';
import { PageBody, Topbar } from '../components/layout/AppShell';
import { Banner, Button, Card, Chip, Dialog, FilterChip, INPUT, Label, PageTitle, TABLE, TD, TH } from '../components/ui';
import { IconSearch } from '../components/icons';
import { ProposeDialog } from './workspace/GlossaryStage';
import type { GlossaryTerm } from '../domain/types';
import { ROLE_USER } from '../domain/people';
import { can } from '../domain/permissions';
import { cn } from '../lib/cn';

type Filter = 'all' | 'unlinked' | 'pending';
const STATUS_TONE = { approved: 'ok', draft: 'neutral', proposed: 'info' } as const;
const STATUS_LABEL = { approved: 'Approved', draft: 'Draft', proposed: 'In review' } as const;

export function Glossary() {
  const terms = useStore((s) => s.terms);
  const products = useStore((s) => s.products);
  const role = useStore((s) => s.role);
  const approveTerm = useStore((s) => s.approveTerm);
  const toast = useStore((s) => s.toast);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [domain, setDomain] = useState('');
  const [linking, setLinking] = useState<GlossaryTerm | null>(null);
  const [adding, setAdding] = useState(false);

  const withLinks = useMemo(() => terms.map((t) => ({ t, links: termLinks(t, products) })), [terms, products]);
  const needsLinking = withLinks.filter((x) => x.t.status === 'approved' && x.links.length === 0);
  const pending = withLinks.filter((x) => x.t.status !== 'approved');
  const rows = withLinks.filter(({ t, links }) => {
    if (filter === 'unlinked' && !(t.status === 'approved' && links.length === 0)) return false;
    if (filter === 'pending' && t.status === 'approved') return false;
    if (domain && t.domain !== domain) return false;
    if (q.trim() && !`${t.name} ${t.definition} ${t.synonyms.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())) return false;
    return true;
  });

  const selectedId = params.get('term');
  const selected = withLinks.find((x) => x.t.id === selectedId);
  const open = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('term', id);
    else next.delete('term');
    setParams(next, { replace: true });
  };
  const me = ROLE_USER[role];
  const assetHref = (id: string) => (products[id] && role !== 'viewer' ? `/products/${id}` : role === 'viewer' && products[id]?.marketplace.publishedVersion ? `/discover?asset=${id}` : undefined);

  return (
    <>
      <Topbar crumbs={[{ label: 'Explore' }, { label: 'Glossary' }]} />
      <PageBody>
        <PageTitle
          title="Business Glossary"
          subtitle={`${terms.length} terms · ${withLinks.reduce((n, x) => n + x.links.length, 0)} links to assets`}
          actions={
            <>
              {needsLinking.length > 0 && <Chip tone="warn">{needsLinking.length} term{needsLinking.length > 1 ? 's' : ''} need linking</Chip>}
              {can(role, 'proposeTerm') && (
                <Button variant="primary" onClick={() => setAdding(true)}>
                  + Add term
                </Button>
              )}
            </>
          }
        />

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-9 min-w-[260px] flex-1 items-center gap-2 rounded-lg border border-line-strong bg-white px-3 text-muted">
            <IconSearch size={16} />
            <input aria-label="Search glossary" placeholder="Search term, definition or synonym" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 border-0 bg-transparent text-[13px] text-ink outline-none" />
          </label>
          <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>All {terms.length}</FilterChip>
          <FilterChip active={filter === 'unlinked'} onClick={() => setFilter('unlinked')}>Needs linking {needsLinking.length}</FilterChip>
          <FilterChip active={filter === 'pending'} onClick={() => setFilter('pending')}>Draft or in review {pending.length}</FilterChip>
          <select aria-label="Domain" className={INPUT + ' w-auto py-1.5'} value={domain} onChange={(e) => setDomain(e.target.value)}>
            <option value="">All domains</option>
            {['Finance', 'Risk', 'Customer', 'Procurement'].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-[999_1_640px] overflow-x-auto">
            <table className={TABLE + ' min-w-[860px]'}>
              <thead>
                <tr>
                  <th scope="col" className={TH} style={{ width: '20%' }}>Term</th>
                  <th scope="col" className={TH} style={{ width: '30%' }}>Definition</th>
                  <th scope="col" className={TH} style={{ width: '10%' }}>Domain</th>
                  <th scope="col" className={TH} style={{ width: '24%' }}>Linked assets</th>
                  <th scope="col" className={TH} style={{ width: '9%' }}>Status</th>
                  <th scope="col" className={TH} style={{ width: '7%' }}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ t, links }) => (
                  <tr key={t.id} className={cn(selectedId === t.id && 'bg-[#F8F9FF]', t.status === 'approved' && links.length === 0 && 'bg-amber-50/50')}>
                    <td className={TD + ' align-top'}>
                      <button type="button" onClick={() => open(t.id)} className="flex flex-col items-start gap-1 text-left">
                        <b className="text-ink hover:text-brand-700">{t.name}</b>
                        {t.synonyms.length > 0 && (
                          <span className="flex flex-wrap gap-1">
                            {t.synonyms.map((s) => (
                              <span key={s} className="rounded-[5px] bg-slate-100 px-1.5 text-[11px] text-slate-600">{s}</span>
                            ))}
                          </span>
                        )}
                        <span className="text-xs text-muted">Steward: {t.steward}</span>
                      </button>
                    </td>
                    <td className={TD + ' align-top text-ink-2'}>{t.definition}</td>
                    <td className={TD + ' align-top'}><Chip>{t.domain}</Chip></td>
                    <td className={TD + ' align-top'}>
                      {links.length === 0 ? (
                        t.status === 'proposed' && t.proposedFor ? (
                          <span className="text-xs text-muted">
                            Will link to <span className="mono">{t.proposedFor.assetId}{t.proposedFor.column ? `.${t.proposedFor.column}` : ''}</span> once approved
                          </span>
                        ) : (
                          <Chip tone="warn">No assets linked</Chip>
                        )
                      ) : (
                        <span className="flex flex-wrap gap-1">
                          {links.map((l) => {
                            const href = assetHref(l.assetId);
                            const cls = cn(
                              'mono inline-flex h-[22px] items-center rounded-md border px-2 text-[11px] font-semibold no-underline',
                              l.via === 'draft' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-brand-200 bg-[#F8F9FF] text-brand-800',
                            );
                            return href ? (
                              <Link key={l.assetId} to={href} className={cls} title={l.via === 'draft' ? 'Linked in an open draft' : 'Linked'}>
                                {l.assetId}
                                {l.via === 'draft' ? ' · draft' : ''}
                              </Link>
                            ) : (
                              <span key={l.assetId} className={cls}>{l.assetId}</span>
                            );
                          })}
                        </span>
                      )}
                    </td>
                    <td className={TD + ' align-top'}><Chip tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Chip></td>
                    <td className={TD + ' align-top text-right'}>
                      {can(role, 'linkTerms') && t.status !== 'proposed' ? (
                        <Button size="sm" variant={t.status === 'approved' && links.length === 0 ? 'primary' : 'default'} onClick={() => setLinking(t)}>
                          Link
                        </Button>
                      ) : t.status === 'proposed' && t.steward === me ? (
                        <Button
                          size="sm"
                          variant="ok"
                          onClick={() => {
                            approveTerm(t.id);
                            toast(`"${t.name}" approved and added to the glossary.`);
                          }}
                        >
                          Approve
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selected && (
            <Card className="sticky top-4 flex min-w-0 flex-[1_1_300px] flex-col gap-3 p-[18px]">
              <div className="flex items-start gap-2">
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <b className="text-[17px]">{selected.t.name}</b>
                  <Chip>{selected.t.domain}</Chip>
                  <Chip tone={STATUS_TONE[selected.t.status]}>{STATUS_LABEL[selected.t.status]}</Chip>
                </div>
                <button type="button" aria-label="Close term panel" onClick={() => open(null)} className="text-muted hover:text-ink">×</button>
              </div>
              <p className="m-0 text-[13px] leading-[19px] text-ink-2">{selected.t.definition}</p>
              <div className="flex flex-wrap gap-5">
                <div className="flex flex-col gap-0.5"><Label>Steward</Label><b className="text-[13px]">{selected.t.steward}</b></div>
                {selected.t.proposedBy && <div className="flex flex-col gap-0.5"><Label>Proposed by</Label><b className="text-[13px]">{selected.t.proposedBy}</b></div>}
              </div>
              {selected.t.related.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <Label>Related terms</Label>
                  <span className="flex flex-wrap gap-1.5">{selected.t.related.map((r) => <Chip key={r} tone="brand">{r}</Chip>)}</span>
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <Label>Linked assets ({selected.links.length})</Label>
                {selected.links.length ? (
                  selected.links.map((l) => (
                    <span key={l.assetId} className="mono flex items-center justify-between rounded-lg border border-line px-2.5 py-1.5 text-xs">
                      {l.assetId}
                      {assetHref(l.assetId) && <Link to={assetHref(l.assetId)!} className="font-sans text-xs font-semibold text-brand-600">Open</Link>}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-muted">None yet.</span>
                )}
              </div>
              {can(role, 'linkTerms') && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => toast('Edits to an approved term go to its steward for approval; not part of this prototype yet.', 'info')}>Edit · sends for approval</Button>
                  <Button size="sm" onClick={() => toast(selected.links.length ? 'This term is in use, so it can be deprecated but not deleted.' : 'Deprecation isn’t part of this prototype yet.', 'info')}>Deprecate</Button>
                </div>
              )}
            </Card>
          )}
        </div>
        {needsLinking.length > 0 && filter === 'all' && (
          <Banner tone="warn" title={`${needsLinking.map((x) => x.t.name).join(', ')} ${needsLinking.length > 1 ? 'are' : 'is'} approved but not used by any asset`}>
            Use "Needs linking" to find them, then link them from here or from a Data Product's stage 4.
          </Banner>
        )}
      </PageBody>

      {linking && <LinkDialog term={linking} onClose={() => setLinking(null)} />}
      {adding && <ProposeDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function LinkDialog({ term, onClose }: { term: GlossaryTerm; onClose: () => void }) {
  const products = useStore((s) => s.products);
  const assets = useStore((s) => s.assets);
  const linkTerm = useStore((s) => s.linkTerm);
  const toast = useStore((s) => s.toast);
  const [chosen, setChosen] = useState<string[]>([]);

  const editable = Object.values(products).filter((p) => p.draft && p.draft.state !== 'in_review' && !p.terms.includes(term.id));
  const suggested = editable.filter((p) => assets.find((a) => a.id === p.assetId)?.columns.some((c) => term.columnHints.includes(c.name)));
  const others = editable.filter((p) => !suggested.includes(p));
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const row = (id: string, why?: string) => (
    <label key={id} className={cn('flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2.5 text-[13px]', chosen.includes(id) ? 'border-2 border-brand-600 bg-[#F8F9FF] px-[11px] py-[9px]' : 'border-line')}>
      <input type="checkbox" checked={chosen.includes(id)} onChange={() => toggle(id)} />
      <span className="flex flex-col gap-0.5">
        <b className="mono text-xs">{id}</b>
        {why && <span className="text-xs text-muted">{why}</span>}
      </span>
    </label>
  );

  return (
    <Dialog
      title={`Link "${term.name}" to data products`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={chosen.length === 0}
            onClick={() => {
              chosen.forEach((id) => linkTerm(id, term.id));
              toast(`"${term.name}" linked to ${chosen.length} data product${chosen.length > 1 ? 's' : ''}.`);
              onClose();
            }}
          >
            Link {chosen.length || ''} asset{chosen.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2.5">
        {suggested.length > 0 && <Label>Suggested: a matching column</Label>}
        {suggested.map((p) => {
          const col = assets.find((a) => a.id === p.assetId)?.columns.find((c) => term.columnHints.includes(c.name));
          return row(p.assetId, col ? `column ${col.name}` : undefined);
        })}
        {others.length > 0 && <Label>Other open drafts</Label>}
        {others.map((p) => row(p.assetId))}
        {editable.length === 0 && <p className="m-0 text-[13px] text-muted">No Data Product has an open draft to link to. Links become part of a product's next draft.</p>}
        <p className="m-0 text-xs text-muted">Links go into each product's open draft and are reviewed with it. Drafts in review are locked, so they aren't listed.</p>
      </div>
    </Dialog>
  );
}
