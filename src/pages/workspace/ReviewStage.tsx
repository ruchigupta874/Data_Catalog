import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ownerOf, useStore } from '../../store/store';
import { slaOf } from '../../store/selectors';
import { Avatar, Banner, Button, Card, Chip, EmptyState, INPUT, Label, LinkButton, TABLE, TD, TH } from '../../components/ui';
import { IconLock } from '../../components/icons';
import { ActionBar } from './Workspace';
import type { Asset, Product, ScalarField } from '../../domain/types';
import { SCALAR_FIELDS } from '../../domain/types';
import { checkAll, FIELD_LABEL, isComplete } from '../../domain/completeness';
import { describeOrigin, effectiveGolden, fieldCandidates } from '../../domain/golden';
import { sourceName } from '../../domain/sources';
import { ROLE_USER } from '../../domain/people';
import { can } from '../../domain/permissions';
import { cn } from '../../lib/cn';

export function ReviewStage({ asset, p }: { asset: Asset; p: Product }) {
  const role = useStore((s) => s.role);
  const terms = useStore((s) => s.terms);
  const approve = useStore((s) => s.approve);
  const requestChanges = useStore((s) => s.requestChanges);
  const addComment = useStore((s) => s.addComment);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const [comment, setComment] = useState('');
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [error, setError] = useState('');

  const owner = ownerOf(p);
  const me = ROLE_USER[role];
  const inReview = p.draft?.state === 'in_review';
  const isReviewer = inReview && can(role, 'approve') && owner === me;
  const termName = (id: string) => terms.find((t) => t.id === id)?.name ?? id;

  if (!p.draft && p.approved) return <ApprovedSummary asset={asset} p={p} />;

  if (!inReview) {
    const complete = isComplete(p);
    const failing = checkAll(p).filter((c) => !c.ok);
    return (
      <>
        <div className="px-6 pb-6">
          {complete ? (
            <EmptyState title={p.draft?.state === 'changes_requested' ? 'Ready to resubmit' : 'Ready to submit'} icon={<IconLock size={18} />}>
              All 9 fields are valid. Submit from stage 4 to send draft v{p.draft?.version} to {owner || 'the Data Owner'}.
            </EmptyState>
          ) : (
            <EmptyState title="Review unlocks at 100%" icon={<IconLock size={18} />}>
              Still to fix:{' '}
              {failing.map((f, i) => (
                <span key={f.key}>
                  {i > 0 && ', '}
                  <Link to={`/products/${asset.id}/${f.key === 'glossaryTerms' ? 'glossary' : 'enrich'}`}>{f.label}</Link>
                </span>
              ))}
            </EmptyState>
          )}
          {(p.review?.comments.length ?? 0) > 0 && <Comments p={p} />}
        </div>
        <ActionBar>
          <LinkButton to={`/products/${asset.id}/glossary`}>← Back: Glossary</LinkButton>
          <span className="flex-1" />
          {complete && can(role, 'submit') && (
            <LinkButton variant="primary" to={`/products/${asset.id}/glossary`}>
              Go to Submit
            </LinkButton>
          )}
        </ActionBar>
      </>
    );
  }

  const isUpdate = !!p.approved;
  const sla = slaOf(p);
  const rows = SCALAR_FIELDS.map((f) => {
    const now = effectiveGolden(p, f);
    const before = p.approved?.snapshot.golden[f];
    return { f, now, before, changed: !!before && before.value !== (now?.value ?? '') };
  });
  const dqChanged = isUpdate && p.approved!.snapshot.dqRules !== p.dqRules;
  const termsChanged = isUpdate && p.approved!.snapshot.terms.join() !== p.terms.join();
  const changedCount = rows.filter((r) => r.changed).length + (dqChanged ? 1 : 0) + (termsChanged ? 1 : 0);

  return (
    <>
      <div className="flex flex-col gap-4 px-6 pb-6">
        <Card className="flex flex-col gap-[18px] p-5">
          <div className="flex flex-wrap items-start gap-3.5">
            <div className="flex min-w-[280px] flex-1 flex-col gap-1">
              <span className="text-[11px] font-bold tracking-wider text-brand-600 uppercase">Stage 5 of 6</span>
              <h2 className="m-0 text-[17px] font-bold">{isUpdate ? `Review the update to v${p.draft!.version}` : 'Review the first version'}</h2>
              <p className="m-0 text-[13px] text-muted">
                {isUpdate
                  ? `${changedCount} field${changedCount === 1 ? '' : 's'} changed since approved v${p.approved!.version}, which stays live while you review`
                  : 'Certification request · nothing approved yet, so values are compared with the sources'}
              </p>
            </div>
            <div className="grid grid-cols-[repeat(4,auto)] gap-x-6 gap-y-1.5">
              <Label>Requested by</Label>
              <Label>Submitted</Label>
              <Label>Assigned to</Label>
              <Label>SLA</Label>
              <span className="text-[13px] font-semibold">{p.review?.requestedBy}</span>
              <span className="text-[13px] font-semibold">{p.review?.submittedAt}</span>
              <span className="text-[13px] font-semibold">
                {owner}
                {owner === me ? ' (you)' : ''}
              </span>
              <Chip tone={sla.tone}>{sla.label}</Chip>
            </div>
          </div>

          {p.review?.note && (
            <div className="rounded-[10px] border border-line bg-slate-50 px-3.5 py-3 text-[13px] leading-5 text-ink-2">
              <b className="text-ink">Steward's note:</b> {p.review.note}
            </div>
          )}

          {isUpdate ? (
            <div className="flex flex-col gap-2">
              <div className="overflow-x-auto">
                <table className={TABLE + ' min-w-[860px]'}>
                  <thead>
                    <tr>
                      <th scope="col" className={TH} style={{ width: '18%' }}>Field</th>
                      <th scope="col" className={TH} style={{ width: '41%' }}>Approved v{p.approved!.version} (live)</th>
                      <th scope="col" className={TH} style={{ width: '41%' }}>Proposed v{p.draft!.version}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows
                      .filter((r) => showUnchanged || r.changed)
                      .map((r) => (
                        <tr key={r.f}>
                          <td className={cn(TD, 'align-top', r.changed && 'bg-amber-50')}><b>{FIELD_LABEL[r.f]}</b></td>
                          <td className={cn(TD, 'align-top', r.changed && 'bg-amber-50')}>
                            <span className={r.changed ? 'text-muted line-through' : ''}>{r.before?.value}</span>
                          </td>
                          <td className={cn(TD, 'align-top', r.changed && 'bg-amber-50')}>
                            <span className={r.changed ? 'rounded bg-emerald-50 px-1 text-emerald-900' : ''}>{r.now?.value}</span>
                          </td>
                        </tr>
                      ))}
                    {(dqChanged || showUnchanged) && (
                      <tr>
                        <td className={cn(TD, 'align-top', dqChanged && 'bg-amber-50')}><b>DQ rules</b></td>
                        <td className={cn(TD, 'align-top', dqChanged && 'bg-amber-50')}><span className={dqChanged ? 'text-muted line-through' : ''}>{p.approved!.snapshot.dqRules}</span></td>
                        <td className={cn(TD, 'align-top', dqChanged && 'bg-amber-50')}>{p.dqRules}</td>
                      </tr>
                    )}
                    {(termsChanged || showUnchanged) && (
                      <tr>
                        <td className={cn(TD, 'align-top', termsChanged && 'bg-amber-50')}><b>Glossary terms</b></td>
                        <td className={cn(TD, 'align-top', termsChanged && 'bg-amber-50')}>
                          <span className="flex flex-wrap gap-1">{p.approved!.snapshot.terms.map((t) => <Chip key={t}>{termName(t)}</Chip>)}</span>
                        </td>
                        <td className={cn(TD, 'align-top', termsChanged && 'bg-amber-50')}>
                          <span className="flex flex-wrap gap-1">
                            {p.terms.map((t) => (
                              <Chip key={t} tone={p.approved!.snapshot.terms.includes(t) ? 'neutral' : 'ok'}>
                                {p.approved!.snapshot.terms.includes(t) ? '' : '+ '}
                                {termName(t)}
                              </Chip>
                            ))}
                          </span>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <Button size="sm" className="self-start" onClick={() => setShowUnchanged((v) => !v)}>
                {showUnchanged ? 'Hide unchanged fields' : `Show ${SCALAR_FIELDS.length + 2 - changedCount} unchanged fields`}
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className={TABLE + ' min-w-[900px]'}>
                <thead>
                  <tr>
                    <th scope="col" className={TH} style={{ width: '17%' }}>Field</th>
                    <th scope="col" className={TH} style={{ width: '39%' }}>Proposed (v{p.draft!.version})</th>
                    <th scope="col" className={TH} style={{ width: '18%' }}>Source of value</th>
                    <th scope="col" className={TH} style={{ width: '26%' }}>Other sources said</th>
                  </tr>
                </thead>
                <tbody>
                  {SCALAR_FIELDS.map((f) => (
                    <FirstVersionRow key={f} p={p} f={f} />
                  ))}
                  <tr>
                    <td className={TD + ' align-top'}><b>DQ rules</b></td>
                    <td className={TD + ' align-top'}>{p.dqRules}</td>
                    <td className={TD + ' align-top'}><Chip tone="brand">Written by steward</Chip></td>
                    <td className={TD + ' align-top text-xs text-muted'}>No source holds DQ rules</td>
                  </tr>
                  <tr>
                    <td className={TD + ' align-top'}><b>Glossary terms</b></td>
                    <td className={TD + ' align-top'}>
                      <span className="flex flex-wrap gap-1">{p.terms.map((t) => <Chip key={t}>{termName(t)}</Chip>)}</span>
                      <span className="text-xs text-muted">{Object.keys(p.columnMap).length} of {asset.columns.filter((c) => !c.technical).length} columns mapped to terms</span>
                    </td>
                    <td className={TD + ' align-top'}><Chip tone="brand">Linked by steward</Chip></td>
                    <td className={TD + ' align-top text-xs text-muted'}>—</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <Comments p={p} />

          {(isReviewer || can(role, 'editDraft')) && (
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              Your comment{isReviewer ? <span className="font-normal text-muted">Required if you request changes</span> : null}
              <textarea
                className={cn(INPUT, error && 'border-red-400')}
                rows={2}
                placeholder={isReviewer ? 'Say which field needs work and why' : 'Reply to the reviewer'}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  setError('');
                }}
              />
              {error && <span className="text-xs font-semibold text-red-700">{error}</span>}
            </label>
          )}
          {!isReviewer && can(role, 'approve') && owner !== me && (
            <Banner tone="info" title={`Assigned to ${owner}`}>
              Only the assigned Data Owner can approve this request (approval routes are set in Settings).
            </Banner>
          )}
        </Card>
      </div>

      <ActionBar>
        <LinkButton to={isReviewer ? '/inbox' : `/products/${asset.id}/glossary`}>{isReviewer ? '← Back to Inbox' : '← Back: Glossary'}</LinkButton>
        <span className="flex-1 text-[13px] text-muted">
          {isReviewer ? `Approving makes v${p.draft!.version} the governed version. Publishing is the next stage.` : `Waiting for ${owner}. The draft is locked.`}
        </span>
        {!isReviewer && can(role, 'editDraft') && comment.trim() && (
          <Button
            onClick={() => {
              addComment(asset.id, comment);
              setComment('');
            }}
          >
            Add comment
          </Button>
        )}
        {isReviewer && (
          <>
            <Button
              onClick={() => {
                if (!comment.trim()) {
                  setError('Add a comment saying what needs to change.');
                  return;
                }
                requestChanges(asset.id, comment);
                toast(`Sent back to ${p.review?.requestedBy} with your comment.`, 'info');
                setComment('');
                navigate('/inbox');
              }}
            >
              Request changes
            </Button>
            <Button
              variant="ok"
              onClick={() => {
                approve(asset.id, comment);
                toast(`${asset.name} v${p.draft!.version} approved. It's now the governed version.`);
                navigate(`/products/${asset.id}/publish`);
              }}
            >
              Approve v{p.draft!.version}
            </Button>
          </>
        )}
      </ActionBar>
    </>
  );
}

function FirstVersionRow({ p, f }: { p: Product; f: ScalarField }) {
  const g = effectiveGolden(p, f);
  const others = fieldCandidates(p, f).filter((c) => c.value !== g?.value);
  return (
    <tr>
      <td className={TD + ' align-top'}><b>{FIELD_LABEL[f]}</b></td>
      <td className={TD + ' align-top'}>{g?.value}</td>
      <td className={TD + ' align-top'}>
        <Chip tone={g?.origin.kind === 'agree' ? 'ok' : 'brand'}>{describeOrigin(g, sourceName).replace(/^from /, '')}</Chip>
      </td>
      <td className={TD + ' align-top text-xs text-muted'}>
        {others.length ? others.map((o) => `${sourceName(o.source)}: ${o.value}`).join(' · ') : '—'}
      </td>
    </tr>
  );
}

function Comments({ p }: { p: Product }) {
  const comments = p.review?.comments ?? [];
  if (comments.length === 0) return null;
  return (
    <div className="flex flex-col gap-2.5">
      <Label>Comments</Label>
      {comments.map((c) => (
        <div key={c.id} className="flex items-start gap-2.5">
          <Avatar name={c.by} />
          <div className="flex flex-col gap-0.5 text-[13px] leading-[19px]">
            <span>
              <b>{c.by}</b> <span className="text-xs text-muted">{c.at}</span>
            </span>
            <span>{c.text}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function ApprovedSummary({ asset, p }: { asset: Asset; p: Product }) {
  const terms = useStore((s) => s.terms);
  const a = p.approved!;
  return (
    <>
      <div className="flex flex-col gap-4 px-6 pb-6">
        <Banner tone="ok" title={`Approved v${a.version} by ${a.by} · ${a.at}`}>
          This is the governed version. To change it, use "Edit" at the top; that starts a new draft while v{a.version} stays live.
        </Banner>
        <div className="overflow-x-auto">
          <table className={TABLE + ' min-w-[700px]'}>
            <thead>
              <tr>
                <th scope="col" className={TH} style={{ width: '25%' }}>Field</th>
                <th scope="col" className={TH} style={{ width: '75%' }}>Approved value</th>
              </tr>
            </thead>
            <tbody>
              {SCALAR_FIELDS.map((f) => (
                <tr key={f}>
                  <td className={TD}><b>{FIELD_LABEL[f]}</b></td>
                  <td className={TD}>{a.snapshot.golden[f].value}</td>
                </tr>
              ))}
              <tr>
                <td className={TD}><b>DQ rules</b></td>
                <td className={TD}>{a.snapshot.dqRules}</td>
              </tr>
              <tr>
                <td className={TD}><b>Glossary terms</b></td>
                <td className={TD}>
                  <span className="flex flex-wrap gap-1">{a.snapshot.terms.map((t) => <Chip key={t}>{terms.find((x) => x.id === t)?.name ?? t}</Chip>)}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <ActionBar>
        <LinkButton to={`/products/${asset.id}/history`}>View history</LinkButton>
        <span className="flex-1" />
        <LinkButton variant="primary" to={`/products/${asset.id}/publish`}>
          Continue: Publish →
        </LinkButton>
      </ActionBar>
    </>
  );
}
