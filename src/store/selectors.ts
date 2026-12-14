import type { Product, Role } from '../domain/types';
import { ROLE_USER } from '../domain/people';
import { syncSummary } from '../domain/stages';
import { sourceName } from '../domain/sources';
import { ownerOf, stewardOf, type StoreState } from './store';
import type { Tone } from '../components/ui';

export interface InboxItem {
  id: string;
  title: string;
  assetName?: string;
  detail: string;
  type: string;
  typeTone: Tone;
  stage?: string;
  from: string;
  submitted: string;
  sla?: { label: string; tone: Tone };
  action: { label: string; to: string; primary?: boolean };
  waiting?: boolean;
}

export function slaOf(p: Product): { label: string; tone: Tone } {
  if (p.review?.overdue) return { label: `Overdue · was due ${p.review.due}`, tone: 'err' };
  if (p.review?.dueSoon) return { label: `Due ${p.review.due} · 1 day left`, tone: 'warn' };
  return { label: 'Due in 2 working days', tone: 'info' };
}

export function inboxFor(s: Pick<StoreState, 'products' | 'terms' | 'connections' | 'assets'>, role: Role): InboxItem[] {
  const me = ROLE_USER[role];
  const items: InboxItem[] = [];
  const products = Object.values(s.products);

  if (role === 'owner') {
    for (const p of products) {
      if (p.draft?.state !== 'in_review' || ownerOf(p) !== me || !p.review) continue;
      const isUpdate = !!p.approved;
      items.push({
        id: `rev-${p.assetId}`,
        title: isUpdate ? `Update ${p.assetId} to v${p.draft.version}` : `Certify ${p.assetId} v${p.draft.version}`,
        assetName: p.assetId,
        detail: isUpdate ? `v${p.approved!.version} stays live while you review` : 'First version · all 9 fields valid',
        type: isUpdate ? 'Metadata update' : 'Certification',
        typeTone: isUpdate ? 'neutral' : 'brand',
        stage: '5 · Review',
        from: p.review.requestedBy,
        submitted: p.review.submittedAt,
        sla: slaOf(p),
        action: { label: 'Review', to: `/products/${p.assetId}/review`, primary: true },
      });
    }
  }

  if (role === 'steward') {
    for (const p of products) {
      if (stewardOf(p) !== me && p.review?.requestedBy !== me) continue;
      if (p.draft?.state === 'changes_requested') {
        const last = p.review?.comments.at(-1);
        items.push({
          id: `chg-${p.assetId}`,
          title: `Changes requested on ${p.assetId}`,
          assetName: p.assetId,
          detail: last ? `"${last.text}" (${last.by})` : 'See the reviewer’s comments',
          type: 'Changes requested',
          typeTone: 'warn',
          from: last?.by ?? ownerOf(p),
          submitted: last?.at ?? '',
          action: { label: 'Fix', to: `/products/${p.assetId}`, primary: true },
        });
      } else if (p.draft?.state === 'in_review' && p.review?.requestedBy === me) {
        items.push({
          id: `wait-${p.assetId}`,
          title: `${p.assetId} v${p.draft.version} is with ${ownerOf(p)}`,
          assetName: p.assetId,
          detail: 'Locked while in review. You can withdraw it to make more edits.',
          type: 'Waiting for review',
          typeTone: 'info',
          stage: '5 · Review',
          from: 'You',
          submitted: p.review.submittedAt,
          sla: slaOf(p),
          action: { label: 'Open', to: `/products/${p.assetId}/review` },
          waiting: true,
        });
      }
    }
  }

  if (role === 'steward' || role === 'owner') {
    for (const t of s.terms) {
      if (t.status !== 'proposed' || t.steward !== me) continue;
      items.push({
        id: `term-${t.id}`,
        title: `New glossary term "${t.name}"`,
        detail: t.definition,
        type: 'Glossary term',
        typeTone: 'ai',
        from: t.proposedBy ?? 'Someone',
        submitted: 'Today',
        sla: { label: 'Due in 2 working days', tone: 'info' },
        action: { label: 'Open glossary', to: `/glossary?term=${t.id}` },
      });
    }
  }

  if (role === 'admin') {
    for (const c of s.connections) {
      if (c.status !== 'failed') continue;
      items.push({
        id: `conn-${c.id}`,
        title: `${c.name}: discovery failed`,
        detail: c.error ?? 'Discovery failed',
        type: 'Connection',
        typeTone: 'err',
        from: 'System',
        submitted: c.lastRun,
        action: { label: 'Fix', to: '/sources', primary: true },
      });
    }
    for (const p of products) {
      const failed = syncSummary(p).failed;
      if (failed.length === 0) continue;
      items.push({
        id: `sync-${p.assetId}`,
        title: `Write-back failed for ${p.assetId}`,
        assetName: p.assetId,
        detail: failed.map((t) => `${sourceName(t.id)}: ${t.errors?.[0]?.message ?? 'failed'}`).join(' · '),
        type: 'Sync',
        typeTone: 'err',
        from: 'System',
        submitted: failed[0].at ?? '',
        action: { label: 'Open', to: `/products/${p.assetId}/publish` },
      });
    }
  }

  return items;
}
