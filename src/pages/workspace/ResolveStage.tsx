import { useState } from 'react';
import { useStore } from '../../store/store';
import { Banner, Button, Card, Chip, Dialog, FilterChip, INPUT, LinkButton, SourceTag, TABLE, TD, TH } from '../../components/ui';
import { IconCheck, IconMerge, IconUndo } from '../../components/icons';
import { ActionBar } from './Workspace';
import type { Asset, MatchCandidate, Product, ScalarField, SourceId } from '../../domain/types';
import { SCALAR_FIELDS } from '../../domain/types';
import { conflictSummary, describeOrigin, effectiveGolden, fieldCandidates, hasConflict, includedSources, pendingMatches } from '../../domain/golden';
import { FIELD_LABEL } from '../../domain/completeness';
import { sourceName } from '../../domain/sources';
import { findPerson } from '../../domain/people';
import { can } from '../../domain/permissions';
import { cn } from '../../lib/cn';

type RowFilter = 'all' | 'conflicts' | 'unresolved';

export function ResolveStage({ asset, p }: { asset: Asset; p: Product }) {
  const role = useStore((s) => s.role);
  const decideMatch = useStore((s) => s.decideMatch);
  const chooseValue = useStore((s) => s.chooseValue);
  const writeValue = useStore((s) => s.writeValue);
  const acceptAi = useStore((s) => s.useAiSuggestion);
  const [filter, setFilter] = useState<RowFilter>('conflicts');
  const [rejecting, setRejecting] = useState<MatchCandidate | null>(null);
  const [editing, setEditing] = useState<ScalarField | null>(null);
  const [showAi, setShowAi] = useState(false);

  const editable = can(role, 'editDraft') && !!p.draft && p.draft.state !== 'in_review';
  const anchor = p.sources.find((s) => s.anchor)!;
  const included = includedSources(p);
  const conflicts = conflictSummary(p);
  const pending = pendingMatches(p);
  const hidden = SCALAR_FIELDS.filter((f) => !hasConflict(p, f) && fieldCandidates(p, f).length > 0);

  const rows = SCALAR_FIELDS.filter((f) => {
    if (filter === 'all') return true;
    if (filter === 'conflicts') return hasConflict(p, f);
    return conflicts.unresolved.includes(f);
  });

  return (
    <>
      <div className="flex flex-col gap-4 px-6 pb-6">
        {!editable && p.draft && <ReadOnlyNote p={p} />}
        <Card className="flex flex-col gap-5 p-5">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold tracking-wider text-brand-600 uppercase">Stage 2 of 6</span>
            <h2 className="m-0 text-[17px] font-bold">Resolve sources into a golden record</h2>
            <p className="m-0 text-[13px] text-muted">Confirm which records describe this asset, then choose a value for each field. Source records are never changed.</p>
          </div>

          {/* A: matches */}
          <section className="flex flex-col gap-2.5" aria-labelledby="a-title">
            <div className="flex items-center gap-2">
              <SubStep>A</SubStep>
              <b id="a-title" className="text-sm">Same asset in other systems?</b>
              {pending > 0 ? <Chip tone="warn">{pending} to confirm</Chip> : <Chip tone="ok">Done</Chip>}
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-2.5">
              <Card className="flex flex-col gap-2 bg-slate-50 px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <SourceTag id={anchor.source} />
                  <b className="text-[13px]">{sourceName(anchor.source)}</b>
                  <Chip className="ml-auto">Registered asset</Chip>
                </div>
                <span className="mono text-[11px] break-all">{anchor.ref}</span>
                <span className="text-xs text-muted">The technical record. Others are matched to this one.</span>
              </Card>
              {p.matches.map((m) => (
                <Card
                  key={m.source}
                  className={cn(
                    'flex flex-col gap-2 px-4 py-3.5',
                    m.decision === 'confirmed' && 'border-emerald-200',
                    m.decision === 'rejected' && 'border-dashed bg-slate-50 opacity-80',
                    m.decision === 'suggested' && 'border-amber-300',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <SourceTag id={m.source} />
                    <b className="text-[13px]">{sourceName(m.source)}</b>
                    {m.decision === 'confirmed' && <Chip tone="ok" className="ml-auto">Confirmed</Chip>}
                    {m.decision === 'rejected' && <Chip tone="err" className="ml-auto">Not the same</Chip>}
                    {m.decision === 'suggested' && <Chip tone="warn" className="ml-auto">Suggested match</Chip>}
                  </div>
                  <span className="mono text-[11px] break-all">{m.label}</span>
                  <span className="text-xs text-muted">{m.evidence}</span>
                  {m.reason && <span className="text-xs text-ink-2">Reason: "{m.reason}"</span>}
                  {editable && (
                    <div className="flex flex-wrap gap-2">
                      {m.decision === 'suggested' ? (
                        <>
                          <Button size="sm" variant="ok" onClick={() => decideMatch(asset.id, m.source, 'confirmed')}>
                            <IconCheck size={14} strokeWidth={3} /> Same asset
                          </Button>
                          <Button size="sm" onClick={() => setRejecting(m)}>
                            Not the same
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => decideMatch(asset.id, m.source, 'suggested')}>
                          <IconUndo size={14} /> Undo
                        </Button>
                      )}
                    </div>
                  )}
                </Card>
              ))}
            </div>
            {p.matches.length === 0 && <p className="m-0 text-[13px] text-muted">Discovery found no other system describing this asset.</p>}
          </section>

          {/* B: values */}
          <section className="flex flex-col gap-2.5" aria-labelledby="b-title">
            <div className="flex flex-wrap items-center gap-2">
              <SubStep>B</SubStep>
              <b id="b-title" className="text-sm">Choose a value for each field</b>
              {conflicts.fields.length === 0 ? (
                <Chip tone="ok">No conflicts</Chip>
              ) : conflicts.unresolved.length ? (
                <Chip tone="warn">
                  {conflicts.fields.length - conflicts.unresolved.length} of {conflicts.fields.length} done
                </Chip>
              ) : (
                <Chip tone="ok">All {conflicts.fields.length} resolved</Chip>
              )}
            </div>

            {pending > 0 && (
              <Banner tone="info" title="Confirm the suggested matches first">
                Only confirmed sources take part in the comparison. {pending} suggestion{pending > 1 ? 's are' : ' is'} still waiting above.
              </Banner>
            )}
            {conflicts.unresolved.length > 0 && (
              <Banner tone="warn" icon={<IconMerge size={18} />} title={`${conflicts.unresolved.length} conflict${conflicts.unresolved.length > 1 ? 's' : ''} left: ${conflicts.unresolved.map((f) => FIELD_LABEL[f]).join(', ')}`}>
                You can continue to Enrich now; Submit stays blocked until every conflict is resolved.
              </Banner>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>All fields {SCALAR_FIELDS.length}</FilterChip>
              <FilterChip active={filter === 'conflicts'} onClick={() => setFilter('conflicts')}>Conflicts {conflicts.fields.length}</FilterChip>
              <FilterChip active={filter === 'unresolved'} onClick={() => setFilter('unresolved')}>Unresolved {conflicts.unresolved.length}</FilterChip>
            </div>

            <div className="overflow-x-auto">
              <table className={TABLE + ' min-w-[900px]'}>
                <thead>
                  <tr>
                    <th scope="col" className={TH} style={{ width: '14%' }}>Field</th>
                    {included.map((s) => (
                      <th key={s.source} scope="col" className={TH} style={{ width: `${56 / included.length}%` }}>
                        <span className="inline-flex items-center gap-1.5">
                          <SourceTag id={s.source} /> {sourceName(s.source)}
                        </span>
                      </th>
                    ))}
                    <th scope="col" className={TH} style={{ width: '30%' }}>Golden value</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((f) => {
                    const g = effectiveGolden(p, f);
                    const explicit = p.golden[f];
                    const unresolved = conflicts.unresolved.includes(f);
                    return (
                      <tr key={f}>
                        <td className={TD + ' align-top'}>
                          <b>{FIELD_LABEL[f]}</b>
                        </td>
                        {included.map((s) => {
                          const v = s.values[f];
                          const chosen = explicit?.origin.kind === 'source' && explicit.origin.source === s.source;
                          const person = f === 'owner' && v ? findPerson(v) : undefined;
                          const blocked = f === 'owner' && person?.kind === 'service';
                          return (
                            <td key={s.source} className={cn(TD, 'align-top', chosen && 'bg-brand-50 shadow-[inset_0_0_0_2px_var(--color-brand-600)]')}>
                              {v ? (
                                <label className={cn('flex items-start gap-2', editable && !blocked ? 'cursor-pointer' : 'cursor-default')}>
                                  {hasConflict(p, f) && (
                                    <input
                                      type="radio"
                                      name={`pick-${f}`}
                                      className="mt-0.5"
                                      checked={chosen}
                                      disabled={!editable || blocked}
                                      onChange={() => chooseValue(asset.id, f, s.source)}
                                    />
                                  )}
                                  <span className="flex flex-col gap-0.5">
                                    <span>{v}</span>
                                    {blocked && <span className="text-xs font-semibold text-red-700">Shared account, can't be owner</span>}
                                    {person?.kind === 'team' && <span className="text-xs text-amber-800">A team, not a person</span>}
                                  </span>
                                </label>
                              ) : (
                                <span className="text-xs text-muted">No value</span>
                              )}
                            </td>
                          );
                        })}
                        <td className={cn(TD, 'align-top', unresolved ? 'bg-amber-50' : 'bg-[#FAFBFF]')}>
                          {editing === f ? (
                            <WriteValue
                              field={f}
                              initial={g?.value ?? ''}
                              onCancel={() => setEditing(null)}
                              onSave={(v) => {
                                const basedOn = explicit?.origin.kind === 'source' ? explicit.origin.source : undefined;
                                writeValue(asset.id, f, v, basedOn as SourceId | undefined);
                                setEditing(null);
                              }}
                            />
                          ) : (
                            <div className="flex flex-col gap-1.5">
                              {g ? <b className="font-semibold">{g.value}</b> : <Chip tone="warn" className="self-start">Choose a value</Chip>}
                              {g && <Chip tone="brand" className="self-start">{describeOrigin(g, sourceName)}</Chip>}
                              {!g && <span className="text-xs text-muted">Pick a source or write your own</span>}
                              <div className="flex flex-wrap items-center gap-2">
                                {editable && (
                                  <Button size="sm" variant="ghost" className="px-1.5" onClick={() => setEditing(f)}>
                                    Write my own
                                  </Button>
                                )}
                                {p.aiSuggestion?.field === f && (
                                  <button type="button" onClick={() => setShowAi(true)} className="inline-flex items-center gap-1 text-xs font-semibold text-violet-800 hover:underline">
                                    <Chip tone="ai">AI suggestion</Chip> View merged text
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td className={TD + ' py-8 text-center text-muted'} colSpan={included.length + 2}>
                        {filter === 'unresolved' ? 'Nothing left to resolve.' : 'No conflicts between the confirmed sources.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {filter !== 'all' && hidden.length > 0 && (
              <p className="m-0 text-[13px] text-muted">
                {hidden.length} field{hidden.length > 1 ? 's' : ''} where the sources agree {hidden.length > 1 ? 'are' : 'is'} hidden ({hidden.map((f) => `${FIELD_LABEL[f]}: ${effectiveGolden(p, f)?.value}`).join(', ')}). DQ rules are added in stage 3, glossary terms in stage 4.
              </p>
            )}
          </section>
        </Card>
      </div>

      <ActionBar>
        <LinkButton to={`/products/${asset.id}/classify`}>← Back: Classify</LinkButton>
        <span className="flex-1 text-[13px] text-muted">Changes save automatically · source records stay unchanged</span>
        <LinkButton variant="primary" to={`/products/${asset.id}/enrich`}>
          Continue: Enrich →
        </LinkButton>
      </ActionBar>

      {rejecting && (
        <RejectDialog
          m={rejecting}
          onClose={() => setRejecting(null)}
          onConfirm={(reason) => {
            decideMatch(asset.id, rejecting.source, 'rejected', reason);
            setRejecting(null);
          }}
        />
      )}
      {showAi && p.aiSuggestion && (
        <Dialog
          title="AI-suggested merged description"
          onClose={() => setShowAi(false)}
          footer={
            <>
              <Button onClick={() => setShowAi(false)}>Dismiss</Button>
              {editable && (
                <Button
                  variant="primary"
                  onClick={() => {
                    acceptAi(asset.id);
                    setShowAi(false);
                  }}
                >
                  Use this text
                </Button>
              )}
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Chip tone="ai" className="self-start">AI suggestion · review before using</Chip>
            <p className="m-0 rounded-lg border border-violet-200 bg-violet-50 p-3 text-[13px] leading-5">{p.aiSuggestion.value}</p>
            <p className="m-0 text-xs text-muted">Merged from the descriptions in {included.map((s) => sourceName(s.source)).join(', ')}. Nothing is applied until you choose to use it, and it's recorded as accepted by you.</p>
          </div>
        </Dialog>
      )}
    </>
  );
}

function SubStep({ children }: { children: string }) {
  return <span className="inline-flex size-[22px] items-center justify-center rounded-md bg-navy-900 text-[11px] font-bold text-white">{children}</span>;
}

function WriteValue({ field, initial, onSave, onCancel }: { field: ScalarField; initial: string; onSave: (v: string) => void; onCancel: () => void }) {
  const [v, setV] = useState(initial);
  const long = field === 'description';
  return (
    <div className="flex flex-col gap-2">
      {long ? (
        <textarea aria-label={`Write ${FIELD_LABEL[field]}`} className={INPUT} rows={4} value={v} onChange={(e) => setV(e.target.value)} />
      ) : (
        <input aria-label={`Write ${FIELD_LABEL[field]}`} className={INPUT} value={v} onChange={(e) => setV(e.target.value)} />
      )}
      {long && <span className="text-xs text-muted">{v.trim().length} characters</span>}
      <div className="flex gap-2">
        <Button size="sm" variant="primary" disabled={!v.trim()} onClick={() => onSave(v.trim())}>
          Save
        </Button>
        <Button size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function RejectDialog({ m, onClose, onConfirm }: { m: MatchCandidate; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Dialog
      title={`Not the same asset: ${m.label}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!reason.trim()} onClick={() => onConfirm(reason.trim())}>
            Reject match
          </Button>
        </>
      }
    >
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
        Reason (kept in the audit log)
        <input className={INPUT} placeholder="e.g. Monthly snapshot, different grain" value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <p className="mt-2 mb-0 text-xs text-muted">{m.evidence}. Rejected matches stay listed with the reason, so the next steward can see the decision.</p>
    </Dialog>
  );
}

export function ReadOnlyNote({ p }: { p: Product }) {
  const role = useStore((s) => s.role);
  if (p.draft?.state === 'in_review') return null; // the lock banner already explains it
  return (
    <Banner tone="info" title="Read-only">
      {role === 'owner' ? 'Data Owners review drafts in stage 5; stewards edit them.' : 'Only the Data Steward edits drafts.'} Switch role to Data Steward in the menu to try editing.
    </Banner>
  );
}
