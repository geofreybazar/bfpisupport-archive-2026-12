import type { Role } from '../enums.js';

// contracts/authorization-matrix.md §1. The server stays authoritative; the UI uses this only to hide
// controls. Relation checks (own team, own systems, assignee) happen in the services, not here.
export const PERMISSIONS = [
  'ticket.create',
  'ticket.attach',
  'ticket.read.own',
  'ticket.list.scoped',
  'ticket.message.internal',
  'ticket.work',
  'ticket.assign',
  'ticket.escalate',
  'ticket.set-priority',
  'ticket.triage',
  'content.redact',
  'dashboard.agent',
  'dashboard.lead',
  'dashboard.triage',
  'dashboard.management',
  'admin.users',
  'admin.offices',
  'admin.teams',
  'admin.catalog',
  'admin.settings',
  'audit.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const REQUESTER_BASE = ['ticket.create', 'ticket.attach', 'ticket.read.own'] as const;

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  REQUESTER: [...REQUESTER_BASE],
  SUPPORT_AGENT: [
    ...REQUESTER_BASE,
    'ticket.list.scoped',
    'ticket.message.internal',
    'ticket.work',
    'ticket.escalate',
    'ticket.set-priority',
    'dashboard.agent',
  ],
  TEAM_LEAD: [
    ...REQUESTER_BASE,
    'ticket.list.scoped',
    'ticket.message.internal',
    'ticket.work',
    'ticket.assign',
    'ticket.escalate',
    'ticket.set-priority',
    'ticket.triage',
    'content.redact',
    'dashboard.lead',
  ],
  TRIAGE_OFFICER: [
    ...REQUESTER_BASE,
    'ticket.list.scoped',
    'ticket.message.internal',
    'ticket.assign',
    'ticket.escalate',
    'ticket.set-priority',
    'ticket.triage',
    'dashboard.triage',
  ],
  SYSTEM_OWNER: [...REQUESTER_BASE, 'ticket.list.scoped', 'ticket.message.internal'],
  ADMINISTRATOR: [
    ...REQUESTER_BASE,
    'ticket.list.scoped',
    'content.redact',
    'dashboard.management',
    'admin.users',
    'admin.offices',
    'admin.teams',
    'admin.catalog',
    'admin.settings',
    'audit.read',
  ],
  MANAGEMENT: [...REQUESTER_BASE, 'ticket.list.scoped', 'dashboard.management'],
  AUDITOR: [...REQUESTER_BASE, 'ticket.list.scoped', 'audit.read'],
};

/** Union of the permissions of every role the user holds (roles are additive). */
export function permissionsFor(roles: readonly Role[]): Set<Permission> {
  return new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r]));
}
