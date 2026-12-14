import type { GoldenValue, Product, ScalarField, SourceId, SourceRecord } from './types';
import { SCALAR_FIELDS } from './types';

const norm = (v: string) => v.trim().toLowerCase();

/** The anchor (registered) record plus every source the steward confirmed as the same asset. */
export function includedSources(p: Product): SourceRecord[] {
  return p.sources.filter(
    (s) => s.anchor || p.matches.some((m) => m.source === s.source && m.decision === 'confirmed'),
  );
}

export function pendingMatches(p: Product): number {
  return p.matches.filter((m) => m.decision === 'suggested').length;
}

export interface Candidate {
  source: SourceId;
  value: string;
}

export function fieldCandidates(p: Product, field: ScalarField): Candidate[] {
  return includedSources(p)
    .map((s) => ({ source: s.source, value: s.values[field] ?? '' }))
    .filter((c) => c.value.trim() !== '');
}

/** True when the included sources hold more than one distinct value for the field. */
export function hasConflict(p: Product, field: ScalarField): boolean {
  const distinct = new Set(fieldCandidates(p, field).map((c) => norm(c.value)));
  return distinct.size > 1;
}

/**
 * The value that counts for the draft: the steward's explicit pick or edit,
 * otherwise a value all sources agree on (or the only one available).
 * Undefined when sources disagree and nobody has chosen yet.
 */
export function effectiveGolden(p: Product, field: ScalarField): GoldenValue | undefined {
  const explicit = p.golden[field];
  if (explicit) return explicit;
  const cands = fieldCandidates(p, field);
  if (cands.length === 0) return undefined;
  if (hasConflict(p, field)) return undefined;
  if (cands.length === 1) return { value: cands[0].value, origin: { kind: 'source', source: cands[0].source } };
  return { value: cands[0].value, origin: { kind: 'agree', sources: cands.map((c) => c.source) } };
}

export function goldenValue(p: Product, field: ScalarField): string {
  return effectiveGolden(p, field)?.value ?? '';
}

export interface ConflictSummary {
  fields: ScalarField[];
  unresolved: ScalarField[];
}

export function conflictSummary(p: Product): ConflictSummary {
  const fields = SCALAR_FIELDS.filter((f) => hasConflict(p, f));
  const unresolved = fields.filter((f) => !p.golden[f]);
  return { fields, unresolved };
}

export function describeOrigin(g: GoldenValue | undefined, sourceName: (s: SourceId) => string): string {
  if (!g) return '';
  switch (g.origin.kind) {
    case 'source':
      return `from ${sourceName(g.origin.source)}`;
    case 'agree':
      return g.origin.sources.length > 1 ? 'all sources agree' : `from ${sourceName(g.origin.sources[0])}`;
    case 'written':
      return g.origin.basedOn
        ? `written by ${g.origin.by}, based on ${sourceName(g.origin.basedOn)}`
        : `written by ${g.origin.by}`;
  }
}

/** Freeze the current draft into a snapshot (used on approval). */
export function snapshotGolden(p: Product): Record<ScalarField, GoldenValue> {
  const out = {} as Record<ScalarField, GoldenValue>;
  for (const f of SCALAR_FIELDS) {
    out[f] = effectiveGolden(p, f) ?? { value: '', origin: { kind: 'written', by: 'unknown' } };
  }
  return out;
}
