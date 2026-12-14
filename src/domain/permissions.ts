import type { Role } from './types';

/**
 * Who can do what. One table, so approval routes are configurable rather than
 * hard-coded in screens (assumption 1).
 */
export const PERMISSIONS = {
  promote: ['steward', 'admin'],
  editDraft: ['steward'],
  submit: ['steward'],
  approve: ['owner'],
  syncAndPublish: ['owner', 'admin'],
  linkTerms: ['steward'],
  proposeTerm: ['steward', 'owner'],
  reconnectSource: ['admin'],
  remind: ['steward', 'owner', 'admin'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export type NavId = 'inbox' | 'products' | 'audit' | 'discover' | 'catalog' | 'glossary' | 'sources' | 'settings';

export interface NavItem {
  id: NavId;
  label: string;
  path: string;
  group: 'My work' | 'Govern' | 'Explore' | 'Admin';
  roles: Role[];
}

/** Fixed order for everyone; items a role can't use are hidden. */
export const NAV: NavItem[] = [
  { id: 'inbox', label: 'Inbox', path: '/inbox', group: 'My work', roles: ['admin', 'steward', 'owner'] },
  { id: 'products', label: 'Data Products', path: '/products', group: 'Govern', roles: ['admin', 'steward', 'owner'] },
  { id: 'audit', label: 'Audit log', path: '/audit', group: 'Govern', roles: ['admin', 'steward', 'owner'] },
  { id: 'discover', label: 'Discover', path: '/discover', group: 'Explore', roles: ['admin', 'steward', 'owner', 'viewer'] },
  { id: 'catalog', label: 'Catalog', path: '/catalog', group: 'Explore', roles: ['admin', 'steward', 'owner'] },
  { id: 'glossary', label: 'Glossary', path: '/glossary', group: 'Explore', roles: ['admin', 'steward', 'owner', 'viewer'] },
  { id: 'sources', label: 'Sources', path: '/sources', group: 'Admin', roles: ['admin'] },
  { id: 'settings', label: 'Settings', path: '/settings', group: 'Admin', roles: ['admin'] },
];

export const ROLE_HOME: Record<Role, string> = {
  admin: '/sources',
  steward: '/products',
  owner: '/inbox',
  viewer: '/discover',
};

export function canSeePath(role: Role, pathname: string): boolean {
  const item = NAV.find((n) => pathname === n.path || pathname.startsWith(n.path + '/'));
  if (!item) return true;
  return item.roles.includes(role);
}
