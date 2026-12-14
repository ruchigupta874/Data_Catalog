import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useStore } from '../../store/store';
import { AssumptionChip, Button, Card, Chip, FilterChip, INPUT, Label, LinkButton, Ring } from '../../components/ui';
import { IconCheck } from '../../components/icons';
import { ActionBar } from './Workspace';
import { ReadOnlyNote } from './ResolveStage';
import type { Asset, FieldKey, Product, ScalarField } from '../../domain/types';
import { checkField, completeness, ENRICH_FIELDS, FIELD_LABEL, RULES, type FieldCheck } from '../../domain/completeness';
import { describeOrigin, effectiveGolden, hasConflict } from '../../domain/golden';
import { sourceName } from '../../domain/sources';
import { NAMED_PEOPLE } from '../../domain/people';
import { can } from '../../domain/permissions';
import { cn } from '../../lib/cn';

const OPTIONS: Partial<Record<ScalarField, string[]>> = {
  domain: ['Finance', 'Risk', 'Customer', 'Procurement'],
  classification: ['Public', 'Internal', 'Confidential', 'Restricted'],
  refreshFrequency: ['Real-time', 'Hourly', 'Daily', 'Weekly', 'Monthly'],
  owner: NAMED_PEOPLE,
  steward: NAMED_PEOPLE,
};

export function EnrichStage({ asset, p }: { asset: Asset; p: Product }) {
  const role = useStore((s) => s.role);
  const [filter, setFilter] = useState<'all' | 'fix'>('all');
  const editable = can(role, 'editDraft') && !!p.draft && p.draft.state !== 'in_review';
  const checks = ENRICH_FIELDS.map((k) => checkField(p, k, sourceName));
  const failing = checks.filter((c) => !c.ok);
  const total = completeness(p);
  const shown = filter === 'fix' ? failing : checks;

  return (
    <>
      <div className="flex flex-col gap-4 px-6 pb-6">
        {!editable && p.draft && <ReadOnlyNote p={p} />}
        <div className="flex flex-wrap items-start gap-4">
          <Card className="min-w-0 flex-[999_1_520px] overflow-hidden">
            <div className="flex flex-wrap items-end gap-2.5 border-b border-line px-5 py-[18px]">
              <div className="flex min-w-[260px] flex-1 flex-col gap-1">
                <span className="text-[11px] font-bold tracking-wider text-brand-600 uppercase">Stage 3 of 6</span>
                <h2 className="m-0 text-[17px] font-bold">Fill in the business metadata</h2>
                <p className="m-0 text-[13px] text-muted">8 of the 9 required fields · glossary terms come in stage 4</p>
              </div>
              <div className="flex gap-1.5">
                <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>All 8</FilterChip>
                <FilterChip active={filter === 'fix'} onClick={() => setFilter('fix')}>To fix {failing.length}</FilterChip>
              </div>
            </div>
            {shown.map((c, i) => (
              <FieldRow key={c.key} asset={asset} p={p} check={c} editable={editable} last={i === shown.length - 1} />
            ))}
            {shown.length === 0 && (
              <div className="flex items-center gap-2 px-5 py-6 text-[13px] text-emerald-700">
                <IconCheck size={16} strokeWidth={3} /> All 8 fields in this stage are valid.
              </div>
            )}
          </Card>

          <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-3" aria-label="Stage summary">
            <Card className="flex flex-col gap-3.5 p-[18px]">
              <div className="flex items-center gap-3.5">
                <Ring pct={total.pct} size={64} />
                <div className="flex flex-col gap-0.5">
                  <b className="text-[15px]">
                    {total.valid} of {total.total} valid
                  </b>
                  <span className={cn('text-xs font-semibold', failing.length ? 'text-amber-800' : 'text-emerald-700')}>
                    {failing.length ? `${failing.length} to fix here` : 'This stage is complete'}
                    {p.terms.length === 0 ? ' · terms in stage 4' : ''}
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                {failing.map((c) => (
                  <a key={c.key} href={`#field-${c.key}`} className="flex items-center gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-[13px] text-amber-900 no-underline hover:bg-amber-100">
                    <span className="flex size-[18px] items-center justify-center rounded-full bg-amber-600 text-[11px] font-extrabold text-white">!</span>
                    <b className="min-w-0">{c.label}</b>
                    <span className="ml-auto shrink-0 pl-2 text-xs">{c.reason === 'Missing' ? 'missing' : 'to fix'}</span>
                  </a>
                ))}
                {p.terms.length === 0 && (
                  <Link to={`/products/${asset.id}/glossary`} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[13px] text-ink-2 no-underline hover:bg-slate-100">
                    <span className="flex size-[18px] items-center justify-center rounded-full border-[1.5px] border-line-strong text-[10px] font-bold">4</span>
                    <b>Glossary terms</b>
                    <span className="ml-auto text-xs">stage 4</span>
                  </Link>
                )}
              </div>
            </Card>
            <Card className="flex flex-col gap-2 p-4">
              <span className="flex items-center gap-2">
                <Label>Rules</Label>
                <AssumptionChip />
              </span>
              <p className="m-0 text-[13px] leading-[19px] text-ink-2">
                Description at least {RULES.descriptionMin} characters · DQ rule at least {RULES.dqRuleMin} · at least {RULES.minTerms} glossary term · owner is a named person. Editable in Settings.
              </p>
            </Card>
            <Card className="flex flex-col gap-2 p-4">
              <Label>Next</Label>
              <p className="m-0 text-[13px] leading-[19px] text-ink-2">Link glossary terms in stage 4. Submit is there; it sends the draft to the Data Owner for review.</p>
            </Card>
          </aside>
        </div>
      </div>

      <ActionBar>
        <LinkButton to={`/products/${asset.id}/resolve`}>← Back: Resolve</LinkButton>
        <span className={cn('flex-1 text-[13px]', failing.length ? 'font-semibold text-amber-800' : 'text-muted')}>
          {failing.length ? `${failing.length} field${failing.length > 1 ? 's' : ''} to fix · you can continue; Submit needs every field valid` : 'Stage complete · changes save automatically'}
        </span>
        <LinkButton variant="primary" to={`/products/${asset.id}/glossary`}>
          Continue: Glossary →
        </LinkButton>
      </ActionBar>
    </>
  );
}

function FieldRow({ asset, p, check, editable, last }: { asset: Asset; p: Product; check: FieldCheck; editable: boolean; last: boolean }) {
  const writeValue = useStore((s) => s.writeValue);
  const setDqRules = useStore((s) => s.setDqRules);
  const key = check.key as Exclude<FieldKey, 'glossaryTerms'>;
  const scalar = key !== 'dqRules' ? (key as ScalarField) : null;
  const g = scalar ? effectiveGolden(p, scalar) : undefined;
  const current = scalar ? g?.value ?? '' : p.dqRules;
  const [draft, setDraft] = useState(current);
  useEffect(() => setDraft(current), [current]);

  const commit = (v: string) => {
    const value = v.trim();
    if (value === current.trim()) return;
    if (scalar) {
      if (value) writeValue(asset.id, scalar, value);
    } else setDqRules(asset.id, value);
  };

  const options = scalar ? OPTIONS[scalar] : undefined;
  const long = key === 'description' || key === 'dqRules';
  const conflict = scalar ? hasConflict(p, scalar) && !p.golden[scalar] : false;

  return (
    <div id={`field-${key}`} className={cn('flex flex-wrap items-start gap-x-3.5 gap-y-1.5 px-5 py-3', !last && 'border-b border-slate-100', !check.ok && 'bg-amber-50/70')}>
      <label htmlFor={`in-${key}`} className="flex flex-[0_0_190px] items-center gap-2 pt-2 text-[13px] font-semibold">
        {check.ok ? (
          <span className="flex size-[18px] items-center justify-center rounded-full bg-emerald-700 text-white">
            <IconCheck size={10} strokeWidth={3.5} />
          </span>
        ) : (
          <span className="flex size-[18px] items-center justify-center rounded-full bg-amber-600 text-[11px] font-extrabold text-white">!</span>
        )}
        {FIELD_LABEL[key]}
      </label>
      <div className="flex min-w-[260px] flex-1 flex-col gap-1">
        {!editable ? (
          <span className="pt-2 text-[13px] leading-5">{current || <span className="text-muted">Not set</span>}</span>
        ) : options ? (
          <select
            id={`in-${key}`}
            className={INPUT}
            value={current}
            onChange={(e) => {
              setDraft(e.target.value);
              commit(e.target.value);
            }}
          >
            <option value="" disabled>
              Choose…
            </option>
            {current && !options.includes(current) && <option value={current}>{current}</option>}
            {options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ) : long ? (
          <textarea id={`in-${key}`} className={INPUT} rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={(e) => commit(e.target.value)} />
        ) : (
          <input id={`in-${key}`} className={INPUT} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={(e) => commit(e.target.value)} />
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {!check.ok && check.reason && <span className="font-semibold text-amber-800">{liveReason(key, draft, check.reason)}</span>}
          {conflict && (
            <Link to={`/products/${asset.id}/resolve`} className="font-semibold text-brand-600">
              Resolve in stage 2
            </Link>
          )}
          {long && editable && <span className="text-muted">{draft.trim().length} characters</span>}
          {g && <Chip tone="brand" className="h-5 text-[11px]">{describeOrigin(g, sourceName)}</Chip>}
          {key === 'dqRules' && check.ok && <span className="text-muted">Requirement in business words; rule results come from the DQ service.</span>}
        </div>
      </div>
      {editable && long && draft.trim() !== current.trim() && (
        <Button size="sm" variant="primary" className="mt-1" onClick={() => commit(draft)}>
          Save
        </Button>
      )}
    </div>
  );
}

/** Show the length rule against what's being typed, before it's saved. */
function liveReason(key: FieldKey, typed: string, reason: string): string {
  const n = typed.trim().length;
  if (key === 'description' && n > 0 && n < RULES.descriptionMin) return `${n} of ${RULES.descriptionMin} characters minimum.`;
  if (key === 'dqRules' && n > 0 && n < RULES.dqRuleMin) return `${n} of ${RULES.dqRuleMin} characters minimum. Describe the rule so a business reader understands it.`;
  if ((key === 'description' && n >= RULES.descriptionMin) || (key === 'dqRules' && n >= RULES.dqRuleMin)) return 'Looks good · click Save or leave the field to save';
  return reason;
}
