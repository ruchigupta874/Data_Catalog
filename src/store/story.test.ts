import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from './store';
import { inboxFor } from './selectors';
import { currentBucket } from '../domain/stages';
import { isComplete } from '../domain/completeness';

const s = () => useStore.getState();
const M22 = 'M22_LOAN_TRANSACTION';

describe('the M22 story, end to end', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    s().resetDemo();
    s().setRole('steward');
  });

  it('goes from promote to approved, and a new draft never replaces the live version', () => {
    // Stage 1: promote (one already-classified asset is skipped, with a reason)
    const r = s().promote([M22, 'FX_RATES_DAILY'], 'Data Product');
    expect(r.promoted).toEqual([M22]);
    expect(r.skipped[0]).toMatchObject({ id: 'FX_RATES_DAILY' });
    expect(currentBucket(s().products[M22])).toBe('resolve');

    // Stage 2: confirm matches, reject one, choose values
    s().decideMatch(M22, 'UC', 'confirmed');
    s().decideMatch(M22, 'COL', 'confirmed');
    s().decideMatch(M22, 'PV', 'rejected', 'Monthly snapshot, different grain');
    s().chooseValue(M22, 'businessName', 'COL');
    s().chooseValue(M22, 'classification', 'COL');
    s().chooseValue(M22, 'owner', 'UC');
    s().chooseValue(M22, 'refreshFrequency', 'SF');
    s().writeValue(
      M22,
      'description',
      'Authoritative dataset capturing every loan repayment event, including principal, interest, fees and channel. Used by Finance and Risk.',
      'COL',
    );
    expect(currentBucket(s().products[M22])).toBe('enrich');

    // Stage 3: DQ rule
    s().setDqRules(M22, 'Every record has a valid loan_id, a positive repayment amount and a date not in the future.');
    expect(currentBucket(s().products[M22])).toBe('glossary');

    // Stage 4: glossary, then submit
    s().mapColumn(M22, 'principal_amt', 'principal-amount', 'name match');
    expect(s().products[M22].terms).toContain('principal-amount');
    expect(isComplete(s().products[M22])).toBe(true);
    s().submit(M22, 'Three sources disagreed.');
    expect(s().products[M22].draft?.state).toBe('in_review');

    // Locked while in review
    s().setDqRules(M22, 'changed while locked');
    expect(s().products[M22].dqRules).not.toBe('changed while locked');

    // Stage 5: the owner sees it in their inbox and approves
    s().setRole('owner');
    const inbox = inboxFor(s(), 'owner');
    expect(inbox.some((i) => i.id === `rev-${M22}`)).toBe(true);
    s().approve(M22, '');
    const approved = s().products[M22].approved!;
    expect(approved.version).toBe(1);
    expect(approved.snapshot.golden.owner.value).toBe('Arjun Patel');
    expect(currentBucket(s().products[M22])).toBe('publish');

    // Stage 6: write-back with a partial result, retry, then publish
    s().requestSync(M22, ['COL', 'UC']);
    vi.advanceTimersByTime(1500);
    expect(s().products[M22].sync.find((t) => t.id === 'UC')?.status).toBe('partial');
    s().retrySync(M22, 'UC');
    vi.advanceTimersByTime(1300);
    s().setAccessPolicy(M22, 'Finance · internal readers');
    s().publishToMarketplace(M22);
    expect(currentBucket(s().products[M22])).toBe('live');

    // Version rule: editing starts v2; v1 stays approved and published
    s().setRole('steward');
    s().startNewVersion(M22);
    s().writeValue(M22, 'refreshFrequency', 'Hourly');
    const p = s().products[M22];
    expect(p.draft).toEqual({ version: 2, state: 'draft' });
    expect(p.approved?.version).toBe(1);
    expect(p.approved?.snapshot.golden.refreshFrequency.value).toBe('Daily');
    expect(p.marketplace.publishedVersion).toBe(1);
  });

  it('request changes needs a comment and sends the draft back', () => {
    s().setRole('owner');
    s().requestChanges('CLAIMS_TRIAGE', '   ');
    expect(s().products.CLAIMS_TRIAGE.draft?.state).toBe('in_review');
    s().requestChanges('CLAIMS_TRIAGE', 'Say which priority levels exist.');
    expect(s().products.CLAIMS_TRIAGE.draft?.state).toBe('changes_requested');
    expect(s().audit[0]).toMatchObject({ action: 'changes_requested', by: 'Arjun Patel' });
  });
});
