import type { Role } from '../../api/types';

const ALL: Role[] = ['OWNER', 'MANAGER', 'STAFF'];
const MANAGERS: Role[] = ['OWNER', 'MANAGER'];

export interface NavItem {
  to: string;
  labelKey: string;
  roles: Role[];
  onPhone: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/today', labelKey: 'today.title', roles: ALL, onPhone: true },
  { to: '/stock', labelKey: 'stock.title', roles: ALL, onPhone: true },
  { to: '/items', labelKey: 'items.title', roles: ALL, onPhone: true },
  { to: '/categories', labelKey: 'categories.title', roles: MANAGERS, onPhone: false },
  { to: '/reorder', labelKey: 'reorder.title', roles: MANAGERS, onPhone: false },
  { to: '/orders', labelKey: 'orders.title', roles: ALL, onPhone: true },
  { to: '/suppliers', labelKey: 'suppliers.title', roles: MANAGERS, onPhone: false },
  { to: '/reports', labelKey: 'reports.title', roles: MANAGERS, onPhone: false },
  { to: '/history', labelKey: 'history.title', roles: ALL, onPhone: false },
  { to: '/users', labelKey: 'users.title', roles: ['OWNER'], onPhone: false },
];

export function canManage(role: Role | null | undefined): boolean {
  return role === 'OWNER' || role === 'MANAGER';
}

export function isOwner(role: Role | null | undefined): boolean {
  return role === 'OWNER';
}

export function navFor(role: Role | null | undefined, phoneOnly = false): NavItem[] {
  if (!role) return [];
  return NAV_ITEMS.filter(
    (entry) => entry.roles.includes(role) && (!phoneOnly || entry.onPhone),
  );
}
