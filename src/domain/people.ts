import type { Person, Role } from './types';

export const PEOPLE: Person[] = [
  { name: 'Sarah Chen', initials: 'SC', kind: 'person' },
  { name: 'Arjun Patel', initials: 'AP', kind: 'person' },
  { name: 'Marcus Lee', initials: 'ML', kind: 'person' },
  { name: 'Priya Nair', initials: 'PN', kind: 'person' },
  { name: 'Elena Rossi', initials: 'ER', kind: 'person' },
  { name: 'David Okafor', initials: 'DO', kind: 'person' },
  { name: 'Maya Iyer', initials: 'MI', kind: 'person' },
  { name: 'Leah Brooks', initials: 'LB', kind: 'person' },
  { name: 'svc_finance_admin', initials: 'SV', kind: 'service' },
  { name: 'Finance Data Office', initials: 'FD', kind: 'team' },
];

/** Who you are when you switch to each role in the prototype. */
export const ROLE_USER: Record<Role, string> = {
  admin: 'Maya Iyer',
  steward: 'Sarah Chen',
  owner: 'Arjun Patel',
  viewer: 'Leah Brooks',
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Platform Admin',
  steward: 'Data Steward',
  owner: 'Data Owner',
  viewer: 'Business Viewer',
};

export function findPerson(name: string | undefined): Person | undefined {
  if (!name) return undefined;
  return PEOPLE.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
}

export function initials(name: string): string {
  const p = findPerson(name);
  if (p) return p.initials;
  return name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** Owners must be a named person: not a service account, not a team. */
export function ownerProblem(name: string | undefined): string | null {
  if (!name || !name.trim()) return 'Missing';
  const p = findPerson(name);
  if (p?.kind === 'service') return `"${name}" is a shared service account. Choose a named person.`;
  if (p?.kind === 'team') return `"${name}" is a team. Choose a named person.`;
  if (!p) return `"${name}" isn't a known person in this workspace.`;
  return null;
}

export const NAMED_PEOPLE = PEOPLE.filter((p) => p.kind === 'person').map((p) => p.name);
