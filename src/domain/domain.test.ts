import { describe, expect, it } from 'vitest';
import { SEED_ASSETS, SEED_PRODUCTS, PROMOTE_CANDIDATES } from '../data/seed';
import type { Product } from './types';
import { checkField, completeness, isComplete } from './completeness';
import { conflictSummary, effectiveGolden, hasConflict, includedSources } from './golden';
import { currentBucket, stageStates } from './stages';
import { can, canSeePath } from './permissions';
import { ownerProblem } from './people';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

function m22(): Product {
  const c = PROMOTE_CANDIDATES.M22_LOAN_TRANSACTION;
  return {
    assetId: 'M22_LOAN_TRANSACTION',
    promotedBy: 'Sarah Chen',
    matches: clone(c.matches),
    sources: clone(c.sources),
    golden: {},
    dqRules: '',
    terms: [],
    columnMap: {},
    draft: { version: 1, state: 'draft' },
    approved: null,
    review: null,
    sync: [],
    marketplace: { accessPolicy: null, publishedVersion: null },
  };
}

describe('golden record', () => {
  it('only compares the anchor plus confirmed sources', () => {
    const p = m22();
    expect(includedSources(p).map((s) => s.source)).toEqual(['SF']);
    p.matches[0].decision = 'confirmed'; // UC
    p.matches[1].decision = 'confirmed'; // COL
    p.matches[2].decision = 'rejected'; // PV
    expect(includedSources(p).map((s) => s.source)).toEqual(['SF', 'UC', 'COL']);
  });

  it('finds the 5 conflicts in the M22 story and derives values sources agree on', () => {
    const p = m22();
    p.matches[0].decision = 'confirmed';
    p.matches[1].decision = 'confirmed';
    const s = conflictSummary(p);
    expect(s.fields.sort()).toEqual(['businessName', 'classification', 'description', 'owner', 'refreshFrequency'].sort());
    expect(s.unresolved).toHaveLength(5);
    expect(effectiveGolden(p, 'domain')).toEqual({ value: 'Finance', origin: { kind: 'agree', sources: ['UC', 'COL'] } });
    expect(effectiveGolden(p, 'steward')?.origin).toEqual({ kind: 'source', source: 'COL' });
    expect(effectiveGolden(p, 'classification')).toBeUndefined();
  });

  it('an explicit pick resolves a conflict and keeps its source', () => {
    const p = m22();
    p.matches[0].decision = 'confirmed';
    p.matches[1].decision = 'confirmed';
    p.golden.classification = { value: 'Confidential', origin: { kind: 'source', source: 'COL' } };
    expect(hasConflict(p, 'classification')).toBe(true);
    expect(conflictSummary(p).unresolved).not.toContain('classification');
    expect(effectiveGolden(p, 'classification')?.value).toBe('Confidential');
  });
});

describe('completeness and validation', () => {
  it('explains why each field fails, not just the percentage', () => {
    const p = m22();
    p.matches[0].decision = 'confirmed';
    p.matches[1].decision = 'confirmed';
    expect(checkField(p, 'classification').reason).toMatch(/Sources disagree/);
    p.golden.description = { value: 'Too short', origin: { kind: 'written', by: 'Sarah Chen' } };
    expect(checkField(p, 'description').reason).toBe('9 of 80 characters minimum.');
    p.dqRules = 'Valid loan_id only';
    expect(checkField(p, 'dqRules').reason).toMatch(/^18 of 30 characters minimum/);
    expect(checkField(p, 'glossaryTerms').ok).toBe(false);
  });

  it('rejects service accounts and teams as owner', () => {
    expect(ownerProblem('svc_finance_admin')).toMatch(/service account/);
    expect(ownerProblem('Finance Data Office')).toMatch(/team/);
    expect(ownerProblem('Arjun Patel')).toBeNull();
  });

  it('counts valid fields out of 9 and only completes at 100%', () => {
    const p = clone(SEED_PRODUCTS.LEDGER_DP);
    expect(completeness(p)).toEqual({ valid: 8, total: 9, pct: 89 });
    expect(isComplete(p)).toBe(false);
    p.terms = ['outstanding-balance'];
    expect(isComplete(p)).toBe(true);
  });
});

describe('stages', () => {
  const bucket = (id: string) => currentBucket(SEED_PRODUCTS[id]);
  it('places each seeded product in the stage its open work is in', () => {
    expect(bucket('CUSTOMER_360')).toBe('resolve');
    expect(bucket('SUPPLIER_MASTER')).toBe('resolve');
    expect(bucket('RISK_SCORECARD')).toBe('enrich');
    expect(bucket('VENDOR_RISK')).toBe('enrich');
    expect(bucket('LEDGER_DP')).toBe('glossary');
    expect(bucket('CLAIMS_TRIAGE')).toBe('review');
    expect(bucket('PAYMENTS_FACT')).toBe('review');
    expect(bucket('SPEND_CUBE')).toBe('publish');
    expect(bucket('KYC_VERIFIED')).toBe('live');
  });

  it('locks Review until 100% and flags a failed sync on Publish', () => {
    const asset = SEED_ASSETS.find((a) => a.id === 'RISK_SCORECARD')!;
    const review = stageStates(asset, SEED_PRODUCTS.RISK_SCORECARD).find((s) => s.id === 'review')!;
    expect(review.status).toBe('locked');
    const spend = SEED_ASSETS.find((a) => a.id === 'SPEND_CUBE')!;
    const publish = stageStates(spend, SEED_PRODUCTS.SPEND_CUBE).find((s) => s.id === 'publish')!;
    expect(publish).toMatchObject({ status: 'current', warn: true });
  });
});

describe('permissions', () => {
  it('keeps approval with owners and editing with stewards', () => {
    expect(can('owner', 'approve')).toBe(true);
    expect(can('steward', 'approve')).toBe(false);
    expect(can('steward', 'editDraft')).toBe(true);
    expect(can('owner', 'editDraft')).toBe(false);
  });
  it('hides governance screens from business viewers', () => {
    expect(canSeePath('viewer', '/products/M22_LOAN_TRANSACTION/resolve')).toBe(false);
    expect(canSeePath('viewer', '/discover')).toBe(true);
    expect(canSeePath('steward', '/sources')).toBe(false);
  });
});
