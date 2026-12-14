import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useStore } from '../store/store';
import { PageBody, Topbar } from '../components/layout/AppShell';
import { Avatar, Button, Card, Chip, INPUT, Label, PageTitle, TABLE, TD, TH, type Tone } from '../components/ui';
import type { AuditAction } from '../domain/types';

const ACTION: Record<AuditAction, { label: string; tone: Tone }> = {
  registered: { label: 'Registered', tone: 'neutral' },
  promoted: { label: 'Promoted', tone: 'brand' },
  match_confirmed: { label: 'Match confirmed', tone: 'brand' },
  match_rejected: { label: 'Match rejected', tone: 'err' },
  value_chosen: { label: 'Value chosen', tone: 'brand' },
  edited: { label: 'Edited', tone: 'neutral' },
  term_linked: { label: 'Glossary linked', tone: 'brand' },
  term_unlinked: { label: 'Glossary unlinked', tone: 'neutral' },
  term_proposed: { label: 'Term proposed', tone: 'ai' },
  submitted: { label: 'Submitted', tone: 'info' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
  changes_requested: { label: 'Changes requested', tone: 'warn' },
  approved: { label: 'Approved', tone: 'ok' },
  new_version: { label: 'New version', tone: 'brand' },
  synced: { label: 'Synced', tone: 'ok' },
  sync_partial: { label: 'Sync issue', tone: 'warn' },
  published: { label: 'Published', tone: 'ok' },
  reconnected: { label: 'Reconnected', tone: 'ok' },
  reminder: { label: 'Reminder', tone: 'neutral' },
};

const GROUPS: { label: string; actions: AuditAction[] }[] = [
  { label: 'Edits', actions: ['edited', 'value_chosen'] },
  { label: 'Golden records', actions: ['match_confirmed', 'match_rejected'] },
  { label: 'Glossary', actions: ['term_linked', 'term_unlinked', 'term_proposed'] },
  { label: 'Approvals', actions: ['approved', 'changes_requested'] },
  { label: 'Sync issues', actions: ['sync_partial'] },
];

export function AuditLog() {
  const audit = useStore((s) => s.audit);
  const assets = useStore((s) => s.assets);
  const toast = useStore((s) => s.toast);
  const [q, setQ] = useState('');
  const [asset, setAsset] = useState('');
  const [group, setGroup] = useState<number | null>(null);
  const [user, setUser] = useState('');

  const users = useMemo(() => [...new Set(audit.map((e) => e.by))].sort(), [audit]);
  const rows = audit.filter((e) => {
    if (asset && e.assetId !== asset) return false;
    if (user && e.by !== user) return false;
    if (group !== null && !GROUPS[group].actions.includes(e.action)) return false;
    if (q.trim() && !`${e.detail} ${e.by} ${e.assetId ?? ''} ${ACTION[e.action].label}`.toLowerCase().includes(q.trim().toLowerCase())) return false;
    return true;
  });

  return (
    <>
      <Topbar crumbs={[{ label: 'Govern' }, { label: 'Audit log' }]} />
      <PageBody>
        <PageTitle
          title="Audit log"
          subtitle="All governance activity, newest first: who, when, what changed, and which version"
          actions={<Button onClick={() => toast(`Exported ${rows.length} events (simulated).`)}>Export CSV</Button>}
        />

        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
          <button type="button" onClick={() => setGroup(null)} aria-pressed={group === null} className={'flex flex-col gap-1 rounded-xl border bg-white px-4 py-3.5 text-left ' + (group === null ? 'border-2 border-brand-600 px-[15px] py-[13px]' : 'border-line')}>
            <Label>All activity</Label>
            <span className="text-2xl font-extrabold">{audit.length}</span>
          </button>
          {GROUPS.map((g, i) => {
            const n = audit.filter((e) => g.actions.includes(e.action)).length;
            return (
              <button key={g.label} type="button" onClick={() => setGroup(group === i ? null : i)} aria-pressed={group === i} className={'flex flex-col gap-1 rounded-xl border bg-white px-4 py-3.5 text-left ' + (group === i ? 'border-2 border-brand-600 px-[15px] py-[13px]' : 'border-line')}>
                <Label>{g.label}</Label>
                <span className={'text-2xl font-extrabold ' + (g.label === 'Sync issues' && n ? 'text-amber-700' : g.label === 'Approvals' ? 'text-emerald-700' : '')}>{n}</span>
              </button>
            );
          })}
        </div>

        <Card className="flex flex-wrap items-center gap-2 p-3">
          <input aria-label="Search audit log" placeholder="Search user, action or detail" className={INPUT + ' min-w-[240px] flex-1'} value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="User" className={INPUT + ' w-auto'} value={user} onChange={(e) => setUser(e.target.value)}>
            <option value="">All users</option>
            {users.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
          <select aria-label="Asset" className={INPUT + ' w-auto'} value={asset} onChange={(e) => setAsset(e.target.value)}>
            <option value="">All assets</option>
            {assets.filter((a) => audit.some((e) => e.assetId === a.id)).map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </Card>

        <div className="overflow-x-auto">
          <table className={TABLE + ' min-w-[1000px]'}>
            <thead>
              <tr>
                <th scope="col" className={TH} style={{ width: '12%' }}>Time</th>
                <th scope="col" className={TH} style={{ width: '14%' }}>User</th>
                <th scope="col" className={TH} style={{ width: '14%' }}>Action</th>
                <th scope="col" className={TH} style={{ width: '18%' }}>Asset</th>
                <th scope="col" className={TH} style={{ width: '32%' }}>Details</th>
                <th scope="col" className={TH} style={{ width: '10%' }}>Version</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td className={TD + ' align-top'}><span className="mono text-xs">{e.at}</span></td>
                  <td className={TD + ' align-top'}>
                    <span className="inline-flex items-center gap-2 text-xs">
                      <Avatar name={e.by === 'System' ? 'S Y' : e.by} size={24} />
                      {e.by}
                    </span>
                  </td>
                  <td className={TD + ' align-top'}><Chip tone={ACTION[e.action].tone}>{ACTION[e.action].label}</Chip></td>
                  <td className={TD + ' align-top'}>
                    {e.assetId ? (
                      <Link to={`/products/${e.assetId}/history`} className="mono text-xs font-semibold text-ink no-underline hover:text-brand-700">
                        {e.assetId}
                      </Link>
                    ) : (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </td>
                  <td className={TD + ' align-top'}>{e.detail}</td>
                  <td className={TD + ' align-top'}>{e.version ? <span className="mono rounded-md border border-line px-1.5 py-0.5 text-[11px]">{e.version}</span> : <span className="text-xs text-muted">—</span>}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className={TD + ' py-10 text-center text-muted'}>No events match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="m-0 text-xs text-muted">Showing {rows.length} of {audit.length} events. Each asset's History tab shows the same events for that asset.</p>
      </PageBody>
    </>
  );
}
