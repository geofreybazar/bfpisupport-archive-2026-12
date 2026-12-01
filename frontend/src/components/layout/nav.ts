import type { Permission } from '@isupport/shared';
import {
  CircleHelp,
  FolderTree,
  Inbox,
  LayoutDashboard,
  ListChecks,
  ListTree,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Shown when the user holds this permission; omitted means everyone (IA §2.2). */
  permission?: Permission;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

// IA §2.2, P1 items only. Reports (P2) and Decisions (P2) join with their stories.
export const NAV: NavGroup[] = [
  {
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/my-tickets', label: 'My tickets', icon: Ticket },
    ],
  },
  {
    label: 'Work',
    items: [
      { to: '/queue', label: 'Work queue', icon: ListChecks, permission: 'ticket.work' },
      { to: '/triage', label: 'Triage', icon: Inbox, permission: 'ticket.triage' },
      { to: '/tickets', label: 'All tickets', icon: Search, permission: 'ticket.list.scoped' },
    ],
  },
  {
    label: 'Admin',
    items: [
      { to: '/admin/users', label: 'Users', icon: Users, permission: 'admin.users' },
      { to: '/admin/offices', label: 'Offices', icon: FolderTree, permission: 'admin.offices' },
      { to: '/admin/teams', label: 'Teams', icon: UsersRound, permission: 'admin.teams' },
      { to: '/admin/systems', label: 'Systems', icon: ListTree, permission: 'admin.catalog' },
      { to: '/admin/categories', label: 'Categories', icon: ListTree, permission: 'admin.catalog' },
      { to: '/admin/settings', label: 'Settings', icon: Settings, permission: 'admin.settings' },
      { to: '/admin/audit', label: 'Audit log', icon: ShieldCheck, permission: 'audit.read' },
    ],
  },
  { items: [{ to: '/help', label: 'Help', icon: CircleHelp }] },
];

export const NEW_TICKET: NavItem = { to: '/tickets/new', label: 'New ticket', icon: Plus };

/** The groups and items this user may see (the union of their roles' permissions). */
export function visibleNav(permissions: readonly Permission[]): NavGroup[] {
  const has = new Set(permissions);
  return NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.permission || has.has(i.permission)),
  })).filter((g) => g.items.length > 0);
}

/** Requester-only users get the bottom tab bar on mobile (IA §2.1). */
export function isRequesterOnly(permissions: readonly Permission[]): boolean {
  return visibleNav(permissions).every((g) => g.items.every((i) => !i.permission));
}
