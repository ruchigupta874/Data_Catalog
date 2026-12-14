import { useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { inboxFor } from '../store/selectors';
import { PageBody, Topbar } from '../components/layout/AppShell';
import { Banner, Card, Chip, EmptyState, FilterChip, Label, LinkButton, PageTitle, TABLE, TD, TH } from '../components/ui';
import { IconCheck } from '../components/icons';
import { ROLE_LABEL } from '../domain/people';

export function Inbox() {
  const role = useStore((s) => s.role);
  const products = useStore((s) => s.products);
  const terms = useStore((s) => s.terms);
  const connections = useStore((s) => s.connections);
  const assets = useStore((s) => s.assets);
  const [tab, setTab] = useState<'mine' | 'waiting'>('mine');

  const all = useMemo(() => inboxFor({ products, terms, connections, assets }, role), [products, terms, connections, assets, role]);
  const mine = all.filter((i) => !i.waiting);
  const waiting = all.filter((i) => i.waiting);
  const items = tab === 'mine' ? mine : waiting;
  const overdue = mine.filter((i) => i.sla?.tone === 'err').length;

  return (
    <>
      <Topbar crumbs={[{ label: 'My work' }, { label: 'Inbox' }]} />
      <PageBody>
        <PageTitle
          title="Inbox"
          subtitle={
            role === 'owner'
              ? 'Requests waiting for your decision, nearest deadline first'
              : role === 'steward'
                ? 'Drafts that need your attention, and what you’re waiting on'
                : 'Connection and sync problems to fix'
          }
        />

        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
          <Card className="flex flex-col gap-1 px-4 py-3.5">
            <Label>Waiting for you</Label>
            <span className="text-2xl font-extrabold">{mine.length}</span>
          </Card>
          <Card className={'flex flex-col gap-1 px-4 py-3.5 ' + (overdue ? 'border-red-200 bg-red-50/40' : '')}>
            <Label>Overdue</Label>
            <span className={'text-2xl font-extrabold ' + (overdue ? 'text-red-700' : '')}>{overdue}</span>
          </Card>
          <Card className="flex flex-col gap-1 px-4 py-3.5">
            <Label>{role === 'steward' ? 'With reviewers' : 'Your role'}</Label>
            <span className="text-2xl font-extrabold">{role === 'steward' ? waiting.length : <span className="text-base">{ROLE_LABEL[role]}</span>}</span>
          </Card>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={tab === 'mine'} onClick={() => setTab('mine')}>
            Needs me {mine.length}
          </FilterChip>
          {role === 'steward' && (
            <FilterChip active={tab === 'waiting'} onClick={() => setTab('waiting')}>
              Waiting on others {waiting.length}
            </FilterChip>
          )}
        </div>

        {items.length === 0 ? (
          <EmptyState title={tab === 'mine' ? 'Nothing waiting for you' : 'Nothing with reviewers'} icon={<IconCheck size={18} strokeWidth={2.5} />}>
            {role === 'owner'
              ? 'New requests for assets you own will appear here.'
              : role === 'steward'
                ? 'Drafts that are sent back to you appear here. Start new work from Data Products.'
                : 'All sources and syncs are healthy.'}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className={TABLE + ' min-w-[960px]'}>
              <thead>
                <tr>
                  <th scope="col" className={TH} style={{ width: '34%' }}>Request</th>
                  <th scope="col" className={TH} style={{ width: '14%' }}>Type</th>
                  <th scope="col" className={TH} style={{ width: '10%' }}>Stage</th>
                  <th scope="col" className={TH} style={{ width: '11%' }}>From</th>
                  <th scope="col" className={TH} style={{ width: '10%' }}>Submitted</th>
                  <th scope="col" className={TH} style={{ width: '13%' }}>SLA</th>
                  <th scope="col" className={TH} style={{ width: '8%' }}><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className={TD}>
                      <div className="flex flex-col gap-0.5">
                        <b>{i.title}</b>
                        <span className="line-clamp-2 text-xs text-muted">{i.detail}</span>
                      </div>
                    </td>
                    <td className={TD}><Chip tone={i.typeTone}>{i.type}</Chip></td>
                    <td className={TD}>{i.stage ? <Chip tone="info">{i.stage}</Chip> : <span className="text-xs text-muted">—</span>}</td>
                    <td className={TD + ' text-xs'}>{i.from}</td>
                    <td className={TD + ' text-xs'}>{i.submitted}</td>
                    <td className={TD}>{i.sla ? <Chip tone={i.sla.tone}>{i.sla.label}</Chip> : <span className="text-xs text-muted">—</span>}</td>
                    <td className={TD + ' text-right'}>
                      <LinkButton size="sm" variant={i.action.primary ? 'primary' : 'default'} to={i.action.to} state={{ from: 'inbox' }}>
                        {i.action.label} →
                      </LinkButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {role === 'owner' && (
          <Banner tone="info" title="Why is this here?">
            You're the Data Owner of these assets. Certifications, metadata updates and golden records go to the asset's owner; glossary terms go to the term's steward. The Platform Admin can change these routes in Settings.
          </Banner>
        )}
      </PageBody>
    </>
  );
}
