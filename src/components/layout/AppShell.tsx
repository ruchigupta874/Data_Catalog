import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useStore } from '../../store/store';
import { inboxFor } from '../../store/selectors';
import { NAV, ROLE_HOME, canSeePath, type NavId } from '../../domain/permissions';
import { ROLE_LABEL, ROLE_USER } from '../../domain/people';
import type { Role } from '../../domain/types';
import { APP_NAME, WORKSPACE } from '../../config';
import { cn } from '../../lib/cn';
import { Avatar, Toaster } from '../ui';
import {
  IconBook,
  IconChevronDown,
  IconCompass,
  IconDatabase,
  IconHistory,
  IconInbox,
  IconLayers,
  IconPlug,
  IconRefresh,
  IconSearch,
  IconSliders,
} from '../icons';

const NAV_ICON: Record<NavId, ReactNode> = {
  inbox: <IconInbox />,
  products: <IconLayers />,
  audit: <IconHistory />,
  discover: <IconCompass />,
  catalog: <IconDatabase />,
  glossary: <IconBook />,
  sources: <IconPlug />,
  settings: <IconSliders />,
};

export function AppShell() {
  const role = useStore((s) => s.role);
  const { pathname } = useLocation();
  if (!canSeePath(role, pathname)) return <Navigate to={ROLE_HOME[role]} replace />;
  return (
    <div className="flex min-h-screen flex-wrap">
      <Sidebar />
      <main className="flex min-w-0 flex-[999_1_720px] flex-col">
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}

function Sidebar() {
  const role = useStore((s) => s.role);
  const setRole = useStore((s) => s.setRole);
  const resetDemo = useStore((s) => s.resetDemo);
  const toast = useStore((s) => s.toast);
  const products = useStore((s) => s.products);
  const assets = useStore((s) => s.assets);
  const terms = useStore((s) => s.terms);
  const connections = useStore((s) => s.connections);
  const navigate = useNavigate();

  const inboxCount = useMemo(() => inboxFor({ products, terms, connections, assets }, role).filter((i) => !i.waiting).length, [products, terms, connections, assets, role]);
  const counts: Partial<Record<NavId, { n: number; warn?: boolean }>> = {
    inbox: { n: inboxCount, warn: inboxCount > 0 && role === 'admin' },
    products: { n: Object.keys(products).length },
    catalog: { n: assets.length },
    glossary: { n: terms.length },
    sources: { n: connections.filter((c) => c.status === 'failed').length, warn: true },
  };

  const groups = ['My work', 'Govern', 'Explore', 'Admin'] as const;
  const visible = NAV.filter((n) => n.roles.includes(role));
  const me = ROLE_USER[role];

  const switchRole = (r: Role) => {
    setRole(r);
    navigate(ROLE_HOME[r]);
    toast(`Now viewing as ${ROLE_LABEL[r]} (${ROLE_USER[r]})`, 'info');
  };

  return (
    <div className="flex-[1_1_232px] bg-navy-900 md:max-w-[260px]">
    <aside aria-label="Main navigation" className="sticky top-0 flex max-h-screen min-h-screen flex-col gap-[18px] overflow-y-auto px-3 py-[18px] text-navy-200">
      <Link to={ROLE_HOME[role]} className="flex items-center gap-2.5 px-2 no-underline">
        <span className="flex size-[30px] items-center justify-center rounded-lg bg-brand-600 text-white">
          <IconLayers size={16} strokeWidth={2.2} />
        </span>
        <span>
          <span className="block text-sm font-bold text-white">{APP_NAME}</span>
          <span className="block text-[11px] text-navy-400">{role === 'viewer' ? 'Marketplace' : 'Governance'}</span>
        </span>
      </Link>

      <button type="button" title="Workspace switcher (only one workspace in this prototype)" className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-navy-700 bg-navy-800 px-2.5 text-[13px] font-semibold text-white">
        {WORKSPACE} <IconChevronDown size={14} />
      </button>

      <nav aria-label="Sections" className="flex flex-col gap-3.5">
        {groups.map((g) => {
          const items = visible.filter((n) => n.group === g);
          if (items.length === 0) return null;
          return (
            <div key={g} className="flex flex-col gap-0.5">
              <span className="px-2.5 pb-1 text-[11px] font-bold tracking-[0.08em] text-navy-400 uppercase">{g}</span>
              {items.map((n) => {
                const c = counts[n.id];
                return (
                  <NavLink
                    key={n.id}
                    to={n.path}
                    className={({ isActive }) =>
                      cn(
                        'group flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] no-underline',
                        isActive ? 'bg-brand-600 font-semibold text-white' : 'font-medium text-navy-200 hover:bg-navy-800 hover:text-white',
                      )
                    }
                  >
                    {NAV_ICON[n.id]}
                    {n.label}
                    {c && c.n > 0 && (
                      <span
                        className={cn(
                          'ml-auto rounded-full px-[7px] py-px text-[11px] font-bold',
                          c.warn ? 'bg-amber-500 text-amber-950' : 'bg-navy-700 text-slate-200 group-aria-[current=page]:bg-white/25 group-aria-[current=page]:text-white',
                        )}
                      >
                        {c.n}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2 rounded-[10px] border border-navy-700 bg-navy-800 p-2.5">
        <div className="flex items-center gap-2">
          <Avatar name={me} />
          <div>
            <div className="text-[13px] font-semibold text-white">{me}</div>
            <div className="text-[11px] text-navy-400">Viewing as {ROLE_LABEL[role]}</div>
          </div>
        </div>
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-navy-400">
          Switch role (prototype)
          <select
            value={role}
            onChange={(e) => switchRole(e.target.value as Role)}
            className="h-8 rounded-lg border border-navy-700 bg-navy-900 px-2 text-xs font-semibold text-white"
          >
            {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]} · {ROLE_USER[r]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            if (confirm('Reset all demo data to the start of the story?')) {
              resetDemo();
              navigate(ROLE_HOME[role]);
              toast('Demo data reset to the start of the story.', 'info');
            }
          }}
          className="inline-flex items-center gap-1.5 self-start rounded-md px-1 py-0.5 text-[11px] font-semibold text-navy-400 hover:text-white"
        >
          <IconRefresh size={12} /> Reset demo data
        </button>
      </div>
    </aside>
    </div>
  );
}

export interface Crumb {
  label: string;
  to?: string;
  mono?: boolean;
}

export function Topbar({ crumbs }: { crumbs: Crumb[] }) {
  const role = useStore((s) => s.role);
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const target = role === 'viewer' ? '/discover' : '/catalog';
    navigate(`${target}?q=${encodeURIComponent(q)}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-line bg-white px-6 py-3">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
        {crumbs.map((c, i) => (
          <span key={i} className="inline-flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">›</span>}
            {c.to && i < crumbs.length - 1 ? (
              <Link to={c.to} className={cn('text-muted no-underline hover:text-ink hover:underline', c.mono && 'mono text-xs')}>
                {c.label}
              </Link>
            ) : (
              <span className={cn(i === crumbs.length - 1 ? 'font-semibold text-ink' : '', c.mono && 'mono text-xs')} aria-current={i === crumbs.length - 1 ? 'page' : undefined}>
                {c.label}
              </span>
            )}
          </span>
        ))}
      </nav>
      <div className="flex-1" />
      <form onSubmit={onSearch} className="flex h-9 w-full max-w-[320px] items-center gap-2 rounded-lg border border-line bg-page px-3 text-muted">
        <IconSearch size={16} />
        <input
          aria-label={role === 'viewer' ? 'Search approved data' : 'Search the catalog'}
          placeholder={role === 'viewer' ? 'Search approved data' : 'Search assets by name or path'}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="min-w-0 flex-1 border-0 bg-transparent text-[13px] text-ink outline-none"
        />
      </form>
    </div>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-[18px] p-6', className)}>{children}</div>;
}
