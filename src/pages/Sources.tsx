import { useState } from 'react';
import { Link } from 'react-router';
import { useStore } from '../store/store';
import { PageBody, Topbar } from '../components/layout/AppShell';
import { Banner, Button, Card, Chip, Dialog, Label, PageTitle, SourceTag, TABLE, TD, TH } from '../components/ui';
import type { Connection } from '../domain/types';
import { can } from '../domain/permissions';

export function Sources() {
  const connections = useStore((s) => s.connections);
  const assets = useStore((s) => s.assets);
  const role = useStore((s) => s.role);
  const reconnect = useStore((s) => s.reconnect);
  const toast = useStore((s) => s.toast);
  const [errorOf, setErrorOf] = useState<Connection | null>(null);

  const failed = connections.filter((c) => c.status === 'failed');
  const healthy = connections.filter((c) => c.status === 'connected').length;
  const newCount = assets.filter((a) => a.isNew).length;
  const canFix = can(role, 'reconnectSource');

  const statusChip = (c: Connection) =>
    c.status === 'connected' ? (
      <Chip tone="ok">● Connected</Chip>
    ) : c.status === 'reconnecting' ? (
      <Chip tone="info">Reconnecting…</Chip>
    ) : (
      <Chip tone="err">● Discovery failed</Chip>
    );

  const table = (kind: Connection['kind']) => (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3.5">
        <h2 className="m-0 text-[15px] font-bold">{kind === 'platform' ? 'Data platforms' : 'Metadata catalogs'}</h2>
        <Chip>{connections.filter((c) => c.kind === kind).length}</Chip>
        <span className="text-xs text-muted">{kind === 'platform' ? 'Where the data lives' : 'Where descriptions live; they may conflict'}</span>
      </div>
      <div className="overflow-x-auto">
        <table className={TABLE + ' min-w-[760px] rounded-none border-0'}>
          <thead>
            <tr>
              <th scope="col" className={TH} style={{ width: '30%' }}>{kind === 'platform' ? 'Source' : 'Catalog'}</th>
              <th scope="col" className={TH} style={{ width: '18%' }}>Status</th>
              <th scope="col" className={TH} style={{ width: '18%' }}>{kind === 'platform' ? 'Last discovery' : 'Last read'}</th>
              <th scope="col" className={TH} style={{ width: '20%' }}>{kind === 'platform' ? 'Registered assets' : 'Write-back'}</th>
              <th scope="col" className={TH} style={{ width: '14%' }}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {connections
              .filter((c) => c.kind === kind)
              .map((c) => {
                const count = assets.filter((a) => a.source === c.id).length;
                const fresh = assets.filter((a) => a.source === c.id && a.isNew).length;
                return (
                  <tr key={c.id} className={c.status === 'failed' ? 'bg-red-50/40' : undefined}>
                    <td className={TD}>
                      <span className="flex items-center gap-2">
                        <SourceTag id={c.id} />
                        <b>{c.name}</b>
                      </span>
                    </td>
                    <td className={TD}>{statusChip(c)}</td>
                    <td className={TD}>{c.lastRun}</td>
                    <td className={TD}>
                      {kind === 'platform' ? (
                        <span className="flex items-center gap-2">
                          {count}
                          {fresh > 0 && <Chip tone="brand">+{fresh} new</Chip>}
                        </span>
                      ) : c.writeBack === 'read_write' ? (
                        <Chip tone="brand">Read + write</Chip>
                      ) : (
                        <Chip>Read only</Chip>
                      )}
                    </td>
                    <td className={TD + ' text-right'}>
                      {c.status === 'failed' && canFix ? (
                        <Button size="sm" variant="primary" onClick={() => reconnect(c.id)}>
                          Reconnect
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => toast(`Connection settings for ${c.name} aren't part of this prototype.`, 'info')}>
                          Configure
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </Card>
  );

  return (
    <>
      <Topbar crumbs={[{ label: 'Admin' }, { label: 'Sources' }]} />
      <PageBody>
        <PageTitle
          title="Sources"
          subtitle={`${connections.length} connected systems. Registration itself stays with the existing registration service; this page shows its results.`}
          actions={
            <Button variant="primary" onClick={() => toast('Adding a source isn’t part of this prototype.', 'info')}>
              + Add source
            </Button>
          }
        />

        {failed.map((c) => (
          <Banner
            key={c.id}
            tone="err"
            title={`${c.name}: discovery failed ${c.lastRun}`}
            actions={
              <>
                <Button size="sm" onClick={() => setErrorOf(c)}>
                  View error
                </Button>
                {canFix && (
                  <Button size="sm" variant="primary" onClick={() => reconnect(c.id)}>
                    Reconnect
                  </Button>
                )}
              </>
            }
          >
            {c.error}
          </Banner>
        ))}
        {connections.some((c) => c.status === 'reconnecting') && (
          <Banner tone="info" title="Reconnecting…">Signing in again and re-running discovery.</Banner>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
          <Card className="flex flex-col gap-1 px-4 py-3.5">
            <Label>Healthy sources</Label>
            <span className="text-2xl font-extrabold">
              {healthy} <span className="text-[15px] font-semibold text-muted">of {connections.length}</span>
            </span>
            <span className="text-xs text-muted">{failed.length ? `${failed.length} failing` : 'All healthy'}</span>
          </Card>
          <Card className="flex flex-col gap-1 px-4 py-3.5">
            <Label>Assets registered</Label>
            <span className="text-2xl font-extrabold">{assets.length}</span>
            <span className="text-xs text-muted">Across {new Set(assets.map((a) => a.source)).size} platforms</span>
          </Card>
          <Card className="flex flex-col gap-1 border-brand-200 bg-[#F8F9FF] px-4 py-3.5">
            <Label>New since yesterday</Label>
            <span className="text-2xl font-extrabold">{newCount}</span>
            <Link to="/catalog?filter=new" className="text-[13px] font-semibold text-brand-600">
              View in Catalog →
            </Link>
          </Card>
          <Card className="flex flex-col gap-1 px-4 py-3.5">
            <Label>Last discovery</Label>
            <span className="text-xl font-extrabold">12 min ago</span>
            <span className="text-xs text-muted">Snowflake</span>
          </Card>
        </div>

        {table('platform')}
        {table('catalog')}
      </PageBody>

      {errorOf && (
        <Dialog title={`${errorOf.name}: error details`} onClose={() => setErrorOf(null)} footer={<Button onClick={() => setErrorOf(null)}>Close</Button>}>
          <pre className="m-0 rounded-lg bg-slate-900 p-4 text-xs leading-5 whitespace-pre-wrap text-slate-100">
            {`POST /purview/catalog/api/discovery/run
HTTP 401 Unauthorized
{"error":"invalid_token","message":"The access token expired at 2026-12-14T07:58:02Z"}

Last successful discovery: ${errorOf.lastRun === '2 h ago' ? 'Today 07:55' : errorOf.lastRun}`}
          </pre>
        </Dialog>
      )}
    </>
  );
}
