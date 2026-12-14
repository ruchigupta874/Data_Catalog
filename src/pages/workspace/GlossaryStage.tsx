import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ownerOf, useStore } from '../../store/store';
import { AssumptionChip, Banner, Button, Card, Chip, Dialog, INPUT, Label, LinkButton, Ring, TABLE, TD, TH } from '../../components/ui';
import { IconCheck, IconSearch } from '../../components/icons';
import { ActionBar } from './Workspace';
import { ReadOnlyNote } from './ResolveStage';
import type { Asset, GlossaryTerm, Product } from '../../domain/types';
import { checkAll, completeness, isComplete } from '../../domain/completeness';
import { PROMOTE_CANDIDATES } from '../../data/seed';
import { can } from '../../domain/permissions';
import { REVIEW_SLA_DAYS } from '../../config';
import { cn } from '../../lib/cn';

const STATUS_TONE = { approved: 'ok', draft: 'neutral', proposed: 'info' } as const;

export function GlossaryStage({ asset, p }: { asset: Asset; p: Product }) {
  const role = useStore((s) => s.role);
  const terms = useStore((s) => s.terms);
  const linkTerm = useStore((s) => s.linkTerm);
  const unlinkTerm = useStore((s) => s.unlinkTerm);
  const mapColumn = useStore((s) => s.mapColumn);
  const unmapColumn = useStore((s) => s.unmapColumn);
  const navigate = useNavigate();

  const editable = can(role, 'linkTerms') && !!p.draft && p.draft.state !== 'in_review';
  const [q, setQ] = useState('');
  const [preview, setPreview] = useState<string | null>(p.terms[0] ?? null);
  const [showTech, setShowTech] = useState(false);
  const [proposing, setProposing] = useState<{ column?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);

  const linked = p.terms.map((id) => terms.find((t) => t.id === id)).filter(Boolean) as GlossaryTerm[];
  const catalogHints = PROMOTE_CANDIDATES[asset.id]?.catalogTerms ?? [];

  /** Suggestions: terms already linked in a source catalog, plus terms whose column hints match. */
  const suggestions = useMemo(() => {
    const out: { term: GlossaryTerm; why: string }[] = [];
    for (const t of terms) {
      if (p.terms.includes(t.id) || t.status === 'proposed') continue;
      if (catalogHints.includes(t.id)) out.push({ term: t, why: 'linked in Collibra' });
      else if (asset.columns.some((c) => t.columnHints.includes(c.name))) out.push({ term: t, why: 'matches a column name' });
    }
    return out;
  }, [terms, p.terms, catalogHints, asset.columns]);

  const results = q.trim()
    ? terms.filter((t) => !p.terms.includes(t.id) && `${t.name} ${t.synonyms.join(' ')} ${t.definition}`.toLowerCase().includes(q.toLowerCase())).slice(0, 6)
    : [];

  const columns = asset.columns.filter((c) => showTech || !c.technical);
  const businessCols = asset.columns.filter((c) => !c.technical);
  const mapped = businessCols.filter((c) => p.columnMap[c.name]).length;
  const previewTerm = terms.find((t) => t.id === preview) ?? linked[0] ?? suggestions[0]?.term;
  const total = completeness(p);
  const complete = isComplete(p);
  const failing = checkAll(p).filter((c) => !c.ok);
  const canSubmit = can(role, 'submit') && !!p.draft && p.draft.state !== 'in_review' && complete;
  const owner = ownerOf(p);

  const suggestFor = (col: string) => terms.find((t) => t.columnHints.includes(col) && t.status !== 'proposed');

  return (
    <>
      <div className="flex flex-col gap-4 px-6 pb-6">
        {!editable && p.draft && <ReadOnlyNote p={p} />}
        <div className="flex flex-wrap items-start gap-4">
          <Card className="flex min-w-0 flex-[999_1_560px] flex-col gap-5 p-5">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-bold tracking-wider text-brand-600 uppercase">Stage 4 of 6</span>
              <h2 className="m-0 text-[17px] font-bold">Link business terms</h2>
              <p className="m-0 text-[13px] text-muted">Give the asset its business meaning, so people can find it by the words they use.</p>
            </div>

            {/* A: terms */}
            <section className="flex flex-col gap-2.5" aria-labelledby="ga">
              <div className="flex items-center gap-2">
                <SubStep>A</SubStep>
                <b id="ga" className="text-sm">Terms for this asset</b>
                {linked.length ? <Chip tone="ok">{linked.length} linked</Chip> : <Chip tone="warn">At least 1 required</Chip>}
              </div>
              {linked.length > 0 ? (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-2.5">
                  {linked.map((t) => (
                    <div key={t.id} className={cn('flex min-w-0 flex-col gap-1.5 rounded-[10px] border px-3.5 py-3', preview === t.id ? 'border-brand-600 bg-[#F8F9FF]' : 'border-emerald-200 bg-[#F6FEFA]')}>
                      <button type="button" onClick={() => setPreview(t.id)} className="flex items-center gap-2 text-left">
                        <span className="flex size-[18px] items-center justify-center rounded-full bg-emerald-700 text-white">
                          <IconCheck size={10} strokeWidth={3.5} />
                        </span>
                        <b className="text-[13px]">{t.name}</b>
                      </button>
                      <span className="text-xs text-muted">
                        {t.domain} · {t.status === 'approved' ? 'Approved' : t.status === 'draft' ? 'Draft term' : 'Proposed'}
                        {catalogHints.includes(t.id) ? ' · linked in Collibra' : ''}
                      </span>
                      {editable && (
                        <Button size="sm" variant="ghost" className="self-start px-1.5" onClick={() => unlinkTerm(asset.id, t.id)}>
                          Unlink
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 text-[13px] text-muted">No terms linked yet.</p>
              )}
              {editable && (
                <div className="flex flex-col gap-2">
                  <div className="relative">
                    <label className="flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-white px-3 text-muted focus-within:border-brand-600">
                      <IconSearch size={16} />
                      <input
                        aria-label="Search the glossary"
                        placeholder={`Search ${terms.length} glossary terms by name, synonym or definition`}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        className="min-w-0 flex-1 border-0 bg-transparent text-[13px] text-ink outline-none"
                      />
                    </label>
                    {q.trim() && (
                      <div className="absolute top-10 right-0 left-0 z-20 overflow-hidden rounded-lg border border-line bg-white shadow-lg">
                        {results.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              linkTerm(asset.id, t.id);
                              setPreview(t.id);
                              setQ('');
                            }}
                            className="flex w-full items-center gap-2 border-b border-slate-100 px-3 py-2 text-left text-[13px] hover:bg-brand-50"
                          >
                            <b>{t.name}</b>
                            <Chip tone={STATUS_TONE[t.status]}>{t.status}</Chip>
                            <span className="truncate text-xs text-muted">{t.definition}</span>
                          </button>
                        ))}
                        {results.length === 0 && <div className="px-3 py-2 text-[13px] text-muted">No matching term.</div>}
                        <button type="button" onClick={() => setProposing({})} className="w-full px-3 py-2 text-left text-[13px] font-semibold text-brand-600 hover:bg-brand-50">
                          + Propose "{q.trim()}" as a new term
                        </button>
                      </div>
                    )}
                  </div>
                  {suggestions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted">Suggested:</span>
                      {suggestions.map(({ term, why }) => (
                        <Button
                          key={term.id}
                          size="sm"
                          title={why}
                          onClick={() => {
                            linkTerm(asset.id, term.id);
                            setPreview(term.id);
                          }}
                          onMouseEnter={() => setPreview(term.id)}
                          onFocus={() => setPreview(term.id)}
                        >
                          + {term.name}
                          <span className="font-normal text-muted">· {why}</span>
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* B: columns */}
            <section className="flex flex-col gap-2.5" aria-labelledby="gb">
              <div className="flex flex-wrap items-center gap-2">
                <SubStep>B</SubStep>
                <b id="gb" className="text-sm">Map columns to terms</b>
                <Chip tone="brand">
                  {mapped} of {businessCols.length} business columns
                </Chip>
                <AssumptionChip />
                <span className="text-xs text-muted">Shows coverage; not required to submit</span>
              </div>
              <div className="overflow-x-auto">
                <table className={TABLE + ' min-w-[680px]'}>
                  <thead>
                    <tr>
                      <th scope="col" className={TH} style={{ width: '24%' }}>Column</th>
                      <th scope="col" className={TH} style={{ width: '15%' }}>Type</th>
                      <th scope="col" className={TH} style={{ width: '27%' }}>Business term</th>
                      <th scope="col" className={TH} style={{ width: '18%' }}>Match</th>
                      <th scope="col" className={TH} style={{ width: '16%' }}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {columns.map((c) => {
                      const m = p.columnMap[c.name];
                      const mappedTerm = m && terms.find((t) => t.id === m.termId);
                      const sug = !m ? suggestFor(c.name) : undefined;
                      return (
                        <tr key={c.name} className={sug ? 'bg-[#F8F9FF]' : undefined}>
                          <td className={TD}><span className="mono text-xs">{c.name}</span></td>
                          <td className={TD}><span className="mono text-xs text-muted">{c.type}</span></td>
                          <td className={TD}>
                            {picking === c.name ? (
                              <select
                                autoFocus
                                aria-label={`Term for ${c.name}`}
                                className={INPUT + ' py-1'}
                                defaultValue=""
                                onChange={(e) => {
                                  if (e.target.value) mapColumn(asset.id, c.name, e.target.value, 'picked by steward');
                                  setPicking(null);
                                }}
                                onBlur={() => setPicking(null)}
                              >
                                <option value="">Choose a term…</option>
                                {terms.filter((t) => t.status !== 'proposed').map((t) => (
                                  <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                              </select>
                            ) : mappedTerm ? (
                              <Chip tone="ok">{mappedTerm.name}</Chip>
                            ) : sug ? (
                              <Chip tone={sug.status === 'draft' ? 'warn' : 'brand'}>
                                {sug.name}?{sug.status === 'draft' ? ' · draft term' : ''}
                              </Chip>
                            ) : c.technical ? (
                              <span className="text-xs text-muted">Technical column</span>
                            ) : (
                              <Chip tone="dash">No match</Chip>
                            )}
                          </td>
                          <td className={TD + ' text-xs text-muted'}>
                            {m ? `Accepted · ${m.reason}` : sug ? (sug.status === 'draft' ? 'Suggested · term not approved yet' : 'Suggested · name match') : c.technical ? '—' : 'Nothing similar'}
                          </td>
                          <td className={TD + ' text-right'}>
                            {editable && !c.technical && (
                              m ? (
                                <Button size="sm" variant="ghost" onClick={() => unmapColumn(asset.id, c.name)}>Remove</Button>
                              ) : sug ? (
                                <Button size="sm" variant={sug.status === 'draft' ? 'default' : 'primary'} onClick={() => mapColumn(asset.id, c.name, sug.id, 'name match')}>
                                  Accept
                                </Button>
                              ) : (
                                <span className="inline-flex gap-1">
                                  <Button size="sm" onClick={() => setPicking(c.name)}>Pick</Button>
                                  <Button size="sm" variant="ghost" onClick={() => setProposing({ column: c.name })}>Propose</Button>
                                </span>
                              )
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <button type="button" onClick={() => setShowTech((v) => !v)} className="self-start text-[13px] font-semibold text-brand-600 hover:underline">
                {showTech ? 'Hide' : 'Show'} {asset.columns.length - businessCols.length} technical columns (load dates, audit fields)
              </button>
            </section>
          </Card>

          <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-3" aria-label="Term preview and progress">
            {previewTerm && (
              <Card className="flex flex-col gap-2.5 p-4">
                <Label>Term preview</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-base">{previewTerm.name}</b>
                  <Chip tone={STATUS_TONE[previewTerm.status]}>{previewTerm.status === 'approved' ? 'Approved' : previewTerm.status === 'draft' ? 'Draft term' : 'Proposed'}</Chip>
                </div>
                <p className="m-0 text-[13px] leading-[19px] text-ink-2">{previewTerm.definition}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Chip>{previewTerm.domain}</Chip>
                  <Chip>Steward: {previewTerm.steward}</Chip>
                </div>
                {previewTerm.synonyms.length > 0 && <span className="text-xs text-muted">Synonyms: {previewTerm.synonyms.join(', ')}</span>}
                {previewTerm.status === 'draft' && <span className="text-xs font-semibold text-amber-800">Draft term: can be linked, but it's flagged until approved.</span>}
                <Link to={`/glossary?term=${previewTerm.id}`} className="text-xs font-semibold text-brand-600">Open in glossary</Link>
              </Card>
            )}
            <Card className="flex flex-col gap-2.5 p-4">
              <Label>Missing a term?</Label>
              <p className="m-0 text-[13px] leading-[19px] text-ink-2">Propose it. It goes to the term steward as a separate glossary request and doesn't block this submission.</p>
              {can(role, 'proposeTerm') && (
                <Button size="sm" className="self-start" onClick={() => setProposing({ column: asset.columns.some((c) => c.name === 'channel') && !p.columnMap.channel ? 'channel' : undefined })}>
                  Propose new term
                </Button>
              )}
            </Card>
            <Card className="flex items-center gap-3.5 p-4">
              <Ring pct={total.pct} size={56} />
              <div className="flex flex-col gap-0.5">
                <b className="text-sm">
                  {total.valid} of {total.total} fields valid
                </b>
                <span className="text-xs text-muted">{complete ? 'Ready to submit' : `${failing.map((f) => f.label).join(', ')} still to fix`}</span>
              </div>
            </Card>
          </aside>
        </div>

        {p.draft && !complete && failing.length > 0 && (
          <Banner tone="warn" title="Submit unlocks when all 9 fields are valid">
            Still to fix:{' '}
            {failing.map((f, i) => (
              <span key={f.key}>
                {i > 0 && ', '}
                <Link to={`/products/${asset.id}/${f.key === 'glossaryTerms' ? 'glossary' : 'enrich'}`} className="font-semibold text-amber-900">
                  {f.label}
                </Link>
              </span>
            ))}
          </Banner>
        )}
      </div>

      <ActionBar>
        <LinkButton to={`/products/${asset.id}/enrich`}>← Back: Enrich</LinkButton>
        <span className="flex-1 text-[13px] text-muted">
          {p.draft?.state === 'in_review'
            ? `Submitted · waiting for ${owner}`
            : complete
              ? <>Goes to <b className="text-ink">{owner}</b> (Data Owner) · due within {REVIEW_SLA_DAYS} working days · the draft locks while in review</>
              : 'Submit needs all 9 fields valid'}
        </span>
        {p.draft?.state === 'in_review' ? (
          <LinkButton variant="primary" to={`/products/${asset.id}/review`}>View review →</LinkButton>
        ) : (
          <Button variant="primary" disabled={!canSubmit} onClick={() => setSubmitting(true)} title={!complete ? 'All 9 fields must be valid' : undefined}>
            Submit for review
          </Button>
        )}
      </ActionBar>

      {proposing && <ProposeDialog asset={asset} column={proposing.column} initialName={q.trim()} onClose={() => { setProposing(null); setQ(''); }} />}
      {submitting && (
        <SubmitDialog
          asset={asset}
          owner={owner}
          onClose={() => setSubmitting(false)}
          onDone={() => {
            setSubmitting(false);
            navigate(`/products/${asset.id}/review`);
          }}
        />
      )}
    </>
  );
}

function SubStep({ children }: { children: string }) {
  return <span className="inline-flex size-[22px] items-center justify-center rounded-md bg-navy-900 text-[11px] font-bold text-white">{children}</span>;
}

export function ProposeDialog({ asset, column, initialName = '', onClose }: { asset?: Asset; column?: string; initialName?: string; onClose: () => void }) {
  const proposeTerm = useStore((s) => s.proposeTerm);
  const toast = useStore((s) => s.toast);
  const [name, setName] = useState(initialName || (column === 'channel' ? 'Repayment Channel' : ''));
  const [definition, setDefinition] = useState(column === 'channel' ? 'How a repayment was made: branch, online, direct debit or agent.' : '');
  const [domain, setDomain] = useState('Finance');
  const ok = name.trim().length > 1 && definition.trim().length > 10;
  return (
    <Dialog
      title="Propose a new glossary term"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!ok}
            onClick={() => {
              proposeTerm({ name: name.trim(), definition: definition.trim(), domain, assetId: asset?.id, column });
              toast(`"${name.trim()}" sent to the ${domain} term steward for approval.`);
              onClose();
            }}
          >
            Send for approval
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {column && (
          <p className="m-0 text-[13px] text-muted">
            For column <span className="mono text-xs">{column}</span>
            {asset ? ` in ${asset.name}` : ''}.
          </p>
        )}
        <label className="flex flex-col gap-1 text-[13px] font-semibold">
          Term name
          <input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold">
          Definition
          <textarea className={INPUT} rows={3} value={definition} onChange={(e) => setDefinition(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold">
          Domain
          <select className={INPUT} value={domain} onChange={(e) => setDomain(e.target.value)}>
            {['Finance', 'Risk', 'Customer', 'Procurement'].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <p className="m-0 text-xs text-muted">Glossary approvals run separately from Data Product approvals, so this doesn't hold up the submission.</p>
      </div>
    </Dialog>
  );
}

function SubmitDialog({ asset, owner, onClose, onDone }: { asset: Asset; owner: string; onClose: () => void; onDone: () => void }) {
  const submit = useStore((s) => s.submit);
  const toast = useStore((s) => s.toast);
  const [note, setNote] = useState('');
  return (
    <Dialog
      title={`Submit ${asset.name} for review`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              submit(asset.id, note.trim());
              toast(`Sent to ${owner} for review. Due within ${REVIEW_SLA_DAYS} working days.`);
              onDone();
            }}
          >
            Submit for review
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[13px] text-ink-2">
          It goes to <b>{owner}</b>, the Data Owner. The draft is locked until they approve it or send it back; you can withdraw it to keep editing.
        </p>
        <label className="flex flex-col gap-1 text-[13px] font-semibold">
          Note for the reviewer (optional)
          <textarea
            className={INPUT}
            rows={3}
            placeholder="e.g. Three sources disagreed; I used Collibra's name and took the owner from Unity Catalog."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>
    </Dialog>
  );
}
