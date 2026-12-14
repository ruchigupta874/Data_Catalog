import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import type {
  Asset,
  AuditAction,
  AuditEvent,
  Connection,
  GlossaryTerm,
  GovernanceType,
  Product,
  Role,
  ScalarField,
  SourceId,
  SyncTargetId,
} from '../domain/types';
import { SCALAR_FIELDS } from '../domain/types';
import {
  PROMOTE_CANDIDATES,
  SEED_ASSETS,
  SEED_AUDIT,
  SEED_CONNECTIONS,
  SEED_PRODUCTS,
  SEED_TERMS,
} from '../data/seed';
import { ROLE_USER } from '../domain/people';
import { effectiveGolden, snapshotGolden } from '../domain/golden';
import { FIELD_LABEL, isComplete } from '../domain/completeness';
import { sourceName } from '../domain/sources';
import { STORAGE_KEY } from '../config';

export type ToastTone = 'ok' | 'info' | 'warn' | 'err';
export interface Toast {
  id: string;
  text: string;
  tone: ToastTone;
}

export interface PromoteResult {
  promoted: string[];
  skipped: { id: string; reason: string }[];
}

interface Data {
  role: Role;
  assets: Asset[];
  products: Record<string, Product>;
  terms: GlossaryTerm[];
  connections: Connection[];
  audit: AuditEvent[];
}

interface Actions {
  setRole: (role: Role) => void;
  promote: (ids: string[], type: GovernanceType) => PromoteResult;
  decideMatch: (assetId: string, source: SourceId, decision: 'confirmed' | 'rejected' | 'suggested', reason?: string) => void;
  chooseValue: (assetId: string, field: ScalarField, source: SourceId) => void;
  writeValue: (assetId: string, field: ScalarField, value: string, basedOn?: SourceId) => void;
  useAiSuggestion: (assetId: string) => void;
  setDqRules: (assetId: string, text: string) => void;
  linkTerm: (assetId: string, termId: string) => void;
  unlinkTerm: (assetId: string, termId: string) => void;
  mapColumn: (assetId: string, column: string, termId: string, reason: string) => void;
  unmapColumn: (assetId: string, column: string) => void;
  proposeTerm: (t: { name: string; definition: string; domain: string; assetId?: string; column?: string }) => string;
  approveTerm: (termId: string) => void;
  submit: (assetId: string, note: string) => void;
  withdraw: (assetId: string) => void;
  requestChanges: (assetId: string, comment: string) => void;
  approve: (assetId: string, comment: string) => void;
  addComment: (assetId: string, text: string) => void;
  startNewVersion: (assetId: string) => void;
  requestSync: (assetId: string, targets: SyncTargetId[]) => void;
  retrySync: (assetId: string, target: SyncTargetId) => void;
  setAccessPolicy: (assetId: string, policy: string) => void;
  publishToMarketplace: (assetId: string) => void;
  reconnect: (source: SourceId) => void;
  remindOwners: (assetIds: string[]) => void;
  resetDemo: () => void;
}

interface Ui {
  toasts: Toast[];
  toast: (text: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
}

export type StoreState = Data & Actions & Ui;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function initialData(): Data {
  return {
    role: 'steward',
    assets: clone(SEED_ASSETS),
    products: clone(SEED_PRODUCTS),
    terms: clone(SEED_TERMS),
    connections: clone(SEED_CONNECTIONS),
    audit: clone(SEED_AUDIT),
  };
}

let seq = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export function nowLabel(): string {
  const d = new Date();
  return `Today ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function draftLabel(p: Product): string | undefined {
  if (p.draft) return `draft v${p.draft.version}`;
  if (p.approved) return `v${p.approved.version}`;
  return undefined;
}

export const useStore = create<StoreState>()(
  persist(
    immer((set, get) => {
      const log = (s: Data, action: AuditAction, detail: string, assetId?: string, version?: string) => {
        s.audit.unshift({ id: uid('a'), at: nowLabel(), by: ROLE_USER[s.role], action, assetId, detail, version });
      };

      /** Editing is only possible on an open draft that isn't locked for review. */
      const editable = (s: Data, assetId: string): Product | null => {
        const p = s.products[assetId];
        if (!p || !p.draft || p.draft.state === 'in_review') return null;
        return p;
      };

      const toast = (text: string, tone: ToastTone = 'ok') => {
        const id = uid('t');
        set((s) => {
          s.toasts.push({ id, text, tone });
        });
        setTimeout(() => get().dismissToast(id), 4200);
      };

      return {
        ...initialData(),
        toasts: [],

        toast,
        dismissToast: (id) =>
          set((s) => {
            s.toasts = s.toasts.filter((t) => t.id !== id);
          }),

        setRole: (role) =>
          set((s) => {
            s.role = role;
          }),

        promote: (ids, type) => {
          const result: PromoteResult = { promoted: [], skipped: [] };
          set((s) => {
            for (const id of ids) {
              const a = s.assets.find((x) => x.id === id);
              if (!a) continue;
              if (a.governanceType) {
                const by = a.govTypeSource?.kind === 'person' ? `set by ${a.govTypeSource.by}` : `from ${a.govTypeSource?.kind === 'catalog' ? a.govTypeSource.catalog : 'a catalog'}`;
                result.skipped.push({ id, reason: `already ${a.governanceType}, ${by}` });
                continue;
              }
              a.governanceType = type;
              a.govTypeSource = { kind: 'person', by: ROLE_USER[s.role] };
              a.isNew = false;
              result.promoted.push(id);
              if (type === 'Data Product') {
                const cand = PROMOTE_CANDIDATES[id];
                s.products[id] = {
                  assetId: id,
                  promotedBy: ROLE_USER[s.role],
                  matches: cand ? clone(cand.matches) : [],
                  sources: cand
                    ? clone(cand.sources)
                    : [{ source: a.source, anchor: true, ref: a.path.split(':').slice(1).join(':'), values: {} }],
                  golden: {},
                  aiSuggestion: cand?.aiSuggestion,
                  dqRules: '',
                  terms: [],
                  columnMap: {},
                  draft: { version: 1, state: 'draft' },
                  approved: null,
                  review: null,
                  sync: [
                    { id: 'COL', status: 'not_requested' },
                    { id: 'UC', status: 'not_requested' },
                    { id: 'PV', status: 'unavailable' },
                  ],
                  marketplace: { accessPolicy: null, publishedVersion: null },
                };
              }
              log(s, 'promoted', `Not classified → ${type}.${type === 'Data Product' ? ' Draft v1 created.' : ''}`, id, type === 'Data Product' ? 'draft v1' : undefined);
            }
          });
          return result;
        },

        decideMatch: (assetId, source, decision, reason) =>
          set((s) => {
            const p = editable(s, assetId);
            if (!p) return;
            const m = p.matches.find((x) => x.source === source);
            if (!m) return;
            m.decision = decision;
            m.reason = reason;
            if (decision === 'rejected') {
              // Values picked from a rejected source no longer apply.
              for (const f of SCALAR_FIELDS) {
                const g = p.golden[f];
                if (g?.origin.kind === 'source' && g.origin.source === source) delete p.golden[f];
              }
            }
            if (decision !== 'suggested')
              log(
                s,
                decision === 'confirmed' ? 'match_confirmed' : 'match_rejected',
                `${m.label} (${sourceName(source)})${reason ? `: ${reason}` : ''}`,
                assetId,
                draftLabel(p),
              );
          }),

        chooseValue: (assetId, field, source) =>
          set((s) => {
            const p = editable(s, assetId);
            if (!p) return;
            const rec = p.sources.find((r) => r.source === source);
            const value = rec?.values[field];
            if (!value) return;
            p.golden[field] = { value, origin: { kind: 'source', source } };
            log(s, 'value_chosen', `${FIELD_LABEL[field]}: "${value}" from ${sourceName(source)}`, assetId, draftLabel(p));
          }),

        writeValue: (assetId, field, value, basedOn) =>
          set((s) => {
            const p = editable(s, assetId);
            if (!p) return;
            const before = effectiveGolden(p, field)?.value ?? '';
            if (before === value) return;
            p.golden[field] = { value, origin: { kind: 'written', by: ROLE_USER[s.role], basedOn } };
            log(s, 'edited', `${FIELD_LABEL[field]}: "${before || '—'}" → "${value}"`, assetId, draftLabel(p));
          }),

        useAiSuggestion: (assetId) =>
          set((s) => {
            const p = editable(s, assetId);
            if (!p?.aiSuggestion) return;
            const { field, value } = p.aiSuggestion;
            p.golden[field] = { value, origin: { kind: 'written', by: `${ROLE_USER[s.role]} (AI suggestion accepted)` } };
            log(s, 'edited', `${FIELD_LABEL[field]}: accepted the AI-suggested merge`, assetId, draftLabel(p));
          }),

        setDqRules: (assetId, text) =>
          set((s) => {
            const p = editable(s, assetId);
            if (!p || p.dqRules === text) return;
            const before = p.dqRules;
            p.dqRules = text;
            log(s, 'edited', `DQ rules: "${before || '—'}" → "${text}"`, assetId, draftLabel(p));
          }),

        linkTerm: (assetId, termId) =>
          set((s) => {
            const p = editable(s, assetId);
            if (!p || p.terms.includes(termId)) return;
            p.terms.push(termId);
            const t = s.terms.find((x) => x.id === termId);
            log(s, 'term_linked', `+ ${t?.name ?? termId}`, assetId, draftLabel(p));
          }),

        unlinkTerm: (assetId, termId) =>
          set((s) => {
            const p = editable(s, assetId);
            if (!p) return;
            p.terms = p.terms.filter((x) => x !== termId);
            for (const [col, m] of Object.entries(p.columnMap)) if (m.termId === termId) delete p.columnMap[col];
            const t = s.terms.find((x) => x.id === termId);
            log(s, 'term_unlinked', `− ${t?.name ?? termId}`, assetId, draftLabel(p));
          }),

        mapColumn: (assetId, column, termId, reason) =>
          set((s) => {
            const p = editable(s, assetId);
            if (!p) return;
            p.columnMap[column] = { termId, status: 'accepted', reason };
            // Mapping a column to a term links the term to the asset too.
            if (!p.terms.includes(termId)) p.terms.push(termId);
            const t = s.terms.find((x) => x.id === termId);
            log(s, 'term_linked', `Column ${column} → ${t?.name ?? termId}`, assetId, draftLabel(p));
          }),

        unmapColumn: (assetId, column) =>
          set((s) => {
            const p = editable(s, assetId);
            if (!p) return;
            delete p.columnMap[column];
          }),

        proposeTerm: ({ name, definition, domain, assetId, column }) => {
          const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || uid('term');
          set((s) => {
            if (s.terms.some((t) => t.id === id)) return;
            const steward = domain === 'Finance' ? 'Elena Rossi' : domain === 'Risk' ? 'David Okafor' : domain === 'Customer' ? 'Sarah Chen' : 'Marcus Lee';
            s.terms.push({
              id,
              name,
              definition,
              domain,
              steward,
              status: 'proposed',
              synonyms: [],
              related: [],
              extraLinks: [],
              columnHints: column ? [column] : [],
              proposedBy: ROLE_USER[s.role],
              proposedFor: assetId ? { assetId, column } : undefined,
            });
            log(s, 'term_proposed', `"${name}" sent to the ${domain} term steward (${steward}).`, assetId);
          });
          return id;
        },

        approveTerm: (termId) =>
          set((s) => {
            const t = s.terms.find((x) => x.id === termId);
            if (!t || t.status === 'approved') return;
            t.status = 'approved';
            log(s, 'approved', `Glossary term "${t.name}" approved by its steward.`, t.proposedFor?.assetId);
          }),

        submit: (assetId, note) =>
          set((s) => {
            const p = s.products[assetId];
            if (!p?.draft || p.draft.state === 'in_review' || !isComplete(p)) return;
            const owner = effectiveGolden(p, 'owner')?.value ?? 'the Data Owner';
            const comments = p.review?.comments ?? [];
            p.draft.state = 'in_review';
            p.review = { requestedBy: ROLE_USER[s.role], submittedAt: nowLabel(), due: 'in 2 working days', note, comments };
            log(s, 'submitted', `Draft v${p.draft.version} sent for review to ${owner}.`, assetId, draftLabel(p));
          }),

        withdraw: (assetId) =>
          set((s) => {
            const p = s.products[assetId];
            if (!p?.draft || p.draft.state !== 'in_review') return;
            p.draft.state = 'draft';
            log(s, 'withdrawn', 'Withdrawn from review for more edits.', assetId, draftLabel(p));
          }),

        requestChanges: (assetId, comment) =>
          set((s) => {
            const p = s.products[assetId];
            if (!p?.draft || p.draft.state !== 'in_review' || !comment.trim()) return;
            p.draft.state = 'changes_requested';
            p.review?.comments.push({ id: uid('c'), by: ROLE_USER[s.role], at: nowLabel(), text: comment.trim() });
            log(s, 'changes_requested', comment.trim(), assetId, draftLabel(p));
          }),

        addComment: (assetId, text) =>
          set((s) => {
            const p = s.products[assetId];
            if (!p?.review || !text.trim()) return;
            p.review.comments.push({ id: uid('c'), by: ROLE_USER[s.role], at: nowLabel(), text: text.trim() });
          }),

        approve: (assetId, comment) =>
          set((s) => {
            const p = s.products[assetId];
            if (!p?.draft || p.draft.state !== 'in_review') return;
            const version = p.draft.version;
            if (comment.trim()) p.review?.comments.push({ id: uid('c'), by: ROLE_USER[s.role], at: nowLabel(), text: comment.trim() });
            p.approved = {
              version,
              by: ROLE_USER[s.role],
              at: nowLabel(),
              snapshot: { golden: snapshotGolden(p), dqRules: p.dqRules, terms: [...p.terms] },
            };
            p.draft = null;
            p.review = null;
            p.sync = p.sync.map((t) => (t.status === 'unavailable' ? t : { id: t.id, status: 'not_requested' as const }));
            log(s, 'approved', `Certified v${version}. Audit record sealed.`, assetId, `v${version}`);
          }),

        startNewVersion: (assetId) =>
          set((s) => {
            const p = s.products[assetId];
            if (!p?.approved || p.draft) return;
            const snap = p.approved.snapshot;
            p.golden = clone(snap.golden);
            p.dqRules = snap.dqRules;
            p.terms = [...snap.terms];
            p.draft = { version: p.approved.version + 1, state: 'draft' };
            p.review = null;
            log(s, 'new_version', `Draft v${p.draft.version} started from approved v${p.approved.version}. v${p.approved.version} stays live.`, assetId, draftLabel(p));
          }),

        requestSync: (assetId, targets) => {
          set((s) => {
            const p = s.products[assetId];
            if (!p?.approved) return;
            for (const t of p.sync) if (targets.includes(t.id) && t.status !== 'unavailable') Object.assign(t, { status: 'running', errors: undefined });
          });
          setTimeout(() => {
            set((s) => {
              const p = s.products[assetId];
              if (!p?.approved) return;
              const v = p.approved.version;
              for (const t of p.sync) {
                if (!targets.includes(t.id) || t.status !== 'running') continue;
                t.at = nowLabel();
                if (t.id === 'UC') {
                  // Simulated connector limits: shows a partial result the first time.
                  t.status = 'partial';
                  t.written = 7;
                  t.errors = [
                    { field: 'Data owner', message: `User "${(effectiveGolden(p, 'owner')?.value ?? p.approved.snapshot.golden.owner.value).toLowerCase().replace(' ', '.')}" not found in the Unity workspace` },
                    { field: 'Glossary terms', message: 'Field not supported by this connector' },
                  ];
                  log(s, 'sync_partial', 'Unity Catalog: 7 of 9 fields written. Data owner and glossary terms failed.', assetId, `v${v}`);
                } else {
                  t.status = 'succeeded';
                  t.written = 9;
                  t.errors = undefined;
                  log(s, 'synced', `${sourceName(t.id)}: 9 of 9 fields written.`, assetId, `v${v}`);
                }
              }
            });
          }, 1400);
        },

        retrySync: (assetId, target) => {
          set((s) => {
            const t = s.products[assetId]?.sync.find((x) => x.id === target);
            if (t) t.status = 'running';
          });
          setTimeout(() => {
            set((s) => {
              const p = s.products[assetId];
              const t = p?.sync.find((x) => x.id === target);
              if (!p?.approved || !t) return;
              t.status = 'succeeded';
              t.written = 9;
              t.errors = undefined;
              t.at = nowLabel();
              log(s, 'synced', `${sourceName(target)}: retry succeeded, 9 of 9 fields written.`, assetId, `v${p.approved.version}`);
            });
          }, 1200);
        },

        setAccessPolicy: (assetId, policy) =>
          set((s) => {
            const p = s.products[assetId];
            if (p) p.marketplace.accessPolicy = policy;
          }),

        publishToMarketplace: (assetId) =>
          set((s) => {
            const p = s.products[assetId];
            if (!p?.approved || !p.marketplace.accessPolicy) return;
            p.marketplace.publishedVersion = p.approved.version;
            log(s, 'published', `v${p.approved.version} published to the Marketplace for ${p.marketplace.accessPolicy}.`, assetId, `v${p.approved.version}`);
          }),

        reconnect: (source) => {
          set((s) => {
            const c = s.connections.find((x) => x.id === source);
            if (c) c.status = 'reconnecting';
          });
          setTimeout(() => {
            set((s) => {
              const c = s.connections.find((x) => x.id === source);
              if (!c) return;
              c.status = 'connected';
              c.error = undefined;
              c.lastRun = 'Just now';
              log(s, 'reconnected', `${c.name}: signed in again, discovery ran successfully.`);
            });
            get().toast('Microsoft Purview reconnected. Discovery ran successfully.');
          }, 1500);
        },

        remindOwners: (assetIds) =>
          set((s) => {
            log(s, 'reminder', `Reminder sent to the owners of ${assetIds.length} data product${assetIds.length === 1 ? '' : 's'} with missing fields.`);
          }),

        resetDemo: () =>
          set((s) => {
            const fresh = initialData();
            Object.assign(s, { ...fresh, role: s.role });
          }),
      };
    }),
    {
      name: STORAGE_KEY,
      partialize: (s) => ({
        role: s.role,
        assets: s.assets,
        products: s.products,
        terms: s.terms,
        connections: s.connections,
        audit: s.audit,
      }),
      onRehydrateStorage: () => (state) => {
        // A page reload mid-sync leaves nothing running in the background, so mark it failed.
        if (!state) return;
        for (const p of Object.values(state.products))
          for (const t of p.sync)
            if (t.status === 'running') Object.assign(t, { status: 'failed', errors: [{ field: 'All fields', message: 'Interrupted by a page reload. Retry to send again.' }] });
        for (const c of state.connections) if (c.status === 'reconnecting') c.status = 'failed';
      },
    },
  ),
);

/* ---------------- selectors ---------------- */

export const me = (role: Role) => ROLE_USER[role];

export function useAsset(id: string | undefined) {
  return useStore((s) => s.assets.find((a) => a.id === id));
}

export function useProduct(id: string | undefined) {
  return useStore((s) => (id ? s.products[id] : undefined));
}

export function termById(terms: GlossaryTerm[], id: string) {
  return terms.find((t) => t.id === id);
}

/** Assets each term is linked to: Data Products (draft or approved) plus seeded extra links. */
export function termLinks(term: GlossaryTerm, products: Record<string, Product>) {
  const out: { assetId: string; via: 'draft' | 'approved' | 'other' }[] = [];
  for (const p of Object.values(products)) {
    if (p.terms.includes(term.id)) out.push({ assetId: p.assetId, via: p.draft ? 'draft' : 'approved' });
    else if (p.approved?.snapshot.terms.includes(term.id)) out.push({ assetId: p.assetId, via: 'approved' });
  }
  for (const id of term.extraLinks) if (!out.some((o) => o.assetId === id)) out.push({ assetId: id, via: 'other' });
  return out;
}

export function ownerOf(p: Product): string {
  return effectiveGolden(p, 'owner')?.value || p.approved?.snapshot.golden.owner.value || '';
}

export function stewardOf(p: Product): string {
  return effectiveGolden(p, 'steward')?.value || p.approved?.snapshot.golden.steward.value || '';
}
