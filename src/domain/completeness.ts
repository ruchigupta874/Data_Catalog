import type { FieldKey, Product, ScalarField, SourceId } from './types';
import { effectiveGolden, fieldCandidates, hasConflict } from './golden';
import { ownerProblem } from './people';

/**
 * Validation rules for Data Products. All values are proposals from the brief
 * and still need confirmation (assumption 3), so they live in one place.
 */
export const RULES = {
  descriptionMin: 80,
  dqRuleMin: 30,
  minTerms: 1,
};

export const FIELD_LABEL: Record<FieldKey, string> = {
  businessName: 'Business name',
  description: 'Business description',
  domain: 'Domain',
  classification: 'Classification',
  owner: 'Data owner',
  steward: 'Data steward',
  refreshFrequency: 'Refresh frequency',
  dqRules: 'DQ rules (business wording)',
  glossaryTerms: 'Glossary terms',
};

export const ENRICH_FIELDS: FieldKey[] = [
  'businessName',
  'description',
  'domain',
  'classification',
  'owner',
  'steward',
  'refreshFrequency',
  'dqRules',
];
export const ALL_FIELDS: FieldKey[] = [...ENRICH_FIELDS, 'glossaryTerms'];

export interface FieldCheck {
  key: FieldKey;
  label: string;
  ok: boolean;
  value: string;
  reason?: string;
}

function conflictReason(p: Product, f: ScalarField, sourceName: (s: SourceId) => string): string {
  const byValue = new Map<string, SourceId[]>();
  for (const c of fieldCandidates(p, f)) {
    const list = byValue.get(c.value) ?? [];
    list.push(c.source);
    byValue.set(c.value, list);
  }
  const parts = [...byValue.entries()].map(([v, s]) => `${v} (${s.map(sourceName).join(', ')})`);
  return `Sources disagree: ${parts.join(' vs ')}. Resolve it in stage 2.`;
}

export function checkField(p: Product, key: FieldKey, sourceName: (s: SourceId) => string = (s) => s): FieldCheck {
  const label = FIELD_LABEL[key];
  if (key === 'dqRules') {
    const v = p.dqRules.trim();
    if (!v) return { key, label, ok: false, value: '', reason: 'Missing' };
    if (v.length < RULES.dqRuleMin)
      return { key, label, ok: false, value: v, reason: `${v.length} of ${RULES.dqRuleMin} characters minimum. Describe the rule so a business reader understands it.` };
    return { key, label, ok: true, value: v };
  }
  if (key === 'glossaryTerms') {
    const n = p.terms.length;
    if (n < RULES.minTerms) return { key, label, ok: false, value: '', reason: `At least ${RULES.minTerms} term required. Link terms in stage 4.` };
    return { key, label, ok: true, value: `${n} linked` };
  }
  const g = effectiveGolden(p, key);
  if (!g) {
    if (hasConflict(p, key)) return { key, label, ok: false, value: '', reason: conflictReason(p, key, sourceName) };
    return { key, label, ok: false, value: '', reason: 'Missing' };
  }
  const v = g.value.trim();
  if (!v) return { key, label, ok: false, value: '', reason: 'Missing' };
  if (key === 'description' && v.length < RULES.descriptionMin)
    return { key, label, ok: false, value: v, reason: `${v.length} of ${RULES.descriptionMin} characters minimum.` };
  if (key === 'owner') {
    const problem = ownerProblem(v);
    if (problem) return { key, label, ok: false, value: v, reason: problem };
  }
  return { key, label, ok: true, value: v };
}

export function checkAll(p: Product, sourceName?: (s: SourceId) => string): FieldCheck[] {
  return ALL_FIELDS.map((k) => checkField(p, k, sourceName));
}

export function completeness(p: Product): { valid: number; total: number; pct: number } {
  const checks = checkAll(p);
  const valid = checks.filter((c) => c.ok).length;
  return { valid, total: checks.length, pct: Math.round((valid / checks.length) * 100) };
}

export function enrichValid(p: Product): { valid: number; total: number } {
  const checks = ENRICH_FIELDS.map((k) => checkField(p, k));
  return { valid: checks.filter((c) => c.ok).length, total: checks.length };
}

export function isComplete(p: Product): boolean {
  return completeness(p).valid === ALL_FIELDS.length;
}
