import { z } from 'zod';
import { pageQuery } from './schemas/list.js';

// Mirrors the AuditAction enum in backend/prisma/models/audit.prisma (FR-060).
export const AUDIT_ACTIONS = [
  'AUTH_LOGIN_SUCCESS',
  'AUTH_LOGIN_FAILED',
  'AUTH_LOCKED',
  'AUTH_UNLOCKED',
  'AUTH_PASSWORD_CHANGED',
  'AUTH_PASSWORD_RESET_REQUESTED',
  'AUTH_PASSWORD_RESET',
  'AUTH_SESSIONS_REVOKED',
  'AUTH_MFA_ENROLLED',
  'AUTH_MFA_RESET',
  'AUTH_MFA_FAILED',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_ROLES_CHANGED',
  'USER_DEACTIVATED',
  'USER_REACTIVATED',
  'USER_IMPORT_BATCH',
  'OFFICE_CREATED',
  'OFFICE_UPDATED',
  'OFFICE_MOVED',
  'OFFICE_DEACTIVATED',
  'UNIT_CREATED',
  'UNIT_UPDATED',
  'UNIT_DEACTIVATED',
  'TEAM_CREATED',
  'TEAM_UPDATED',
  'TEAM_MEMBERS_CHANGED',
  'TEAM_DEACTIVATED',
  'SYSTEM_CREATED',
  'SYSTEM_UPDATED',
  'SYSTEM_DEACTIVATED',
  'CATEGORY_CREATED',
  'CATEGORY_UPDATED',
  'CATEGORY_DEACTIVATED',
  'SETTING_CHANGED',
  'TICKET_CREATED',
  'TICKET_ASSIGNED',
  'TICKET_REASSIGNED',
  'TICKET_RECLASSIFIED',
  'TICKET_PRIORITY_CHANGED',
  'TICKET_ESCALATED',
  'TICKET_REJECTED',
  'TICKET_LINKED',
  'TICKET_STARTED',
  'TICKET_AWAITING_REQUESTER',
  'TICKET_RESUMED',
  'TICKET_RESOLVED',
  'TICKET_CONFIRMED',
  'TICKET_REOPENED',
  'TICKET_AUTO_CLOSED',
  'ATTACHMENT_DOWNLOADED',
  'CONTENT_REDACTED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Plain-language names for the audit log (W16). */
export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  AUTH_LOGIN_SUCCESS: 'Signed in',
  AUTH_LOGIN_FAILED: 'Sign-in failed',
  AUTH_LOCKED: 'Account locked',
  AUTH_UNLOCKED: 'Account unlocked',
  AUTH_PASSWORD_CHANGED: 'Password changed',
  AUTH_PASSWORD_RESET_REQUESTED: 'Password reset requested',
  AUTH_PASSWORD_RESET: 'Password reset',
  AUTH_SESSIONS_REVOKED: 'Sessions ended',
  AUTH_MFA_ENROLLED: 'Two-step verification set up',
  AUTH_MFA_RESET: 'Two-step verification reset',
  AUTH_MFA_FAILED: 'Two-step code failed',
  USER_CREATED: 'User created',
  USER_UPDATED: 'User updated',
  USER_ROLES_CHANGED: 'User roles changed',
  USER_DEACTIVATED: 'User deactivated',
  USER_REACTIVATED: 'User reactivated',
  USER_IMPORT_BATCH: 'Users imported',
  OFFICE_CREATED: 'Office created',
  OFFICE_UPDATED: 'Office updated',
  OFFICE_MOVED: 'Office moved',
  OFFICE_DEACTIVATED: 'Office deactivated',
  UNIT_CREATED: 'Unit created',
  UNIT_UPDATED: 'Unit updated',
  UNIT_DEACTIVATED: 'Unit deactivated',
  TEAM_CREATED: 'Team created',
  TEAM_UPDATED: 'Team updated',
  TEAM_MEMBERS_CHANGED: 'Team members changed',
  TEAM_DEACTIVATED: 'Team deactivated',
  SYSTEM_CREATED: 'System created',
  SYSTEM_UPDATED: 'System updated',
  SYSTEM_DEACTIVATED: 'System deactivated',
  CATEGORY_CREATED: 'Category created',
  CATEGORY_UPDATED: 'Category updated',
  CATEGORY_DEACTIVATED: 'Category deactivated',
  SETTING_CHANGED: 'Setting changed',
  TICKET_CREATED: 'Ticket created',
  TICKET_ASSIGNED: 'Ticket assigned',
  TICKET_REASSIGNED: 'Ticket reassigned',
  TICKET_RECLASSIFIED: 'Ticket reclassified',
  TICKET_PRIORITY_CHANGED: 'Ticket priority changed',
  TICKET_ESCALATED: 'Ticket escalated',
  TICKET_REJECTED: 'Ticket rejected',
  TICKET_LINKED: 'Ticket linked',
  TICKET_STARTED: 'Ticket started',
  TICKET_AWAITING_REQUESTER: 'Ticket waiting for requester',
  TICKET_RESUMED: 'Ticket resumed',
  TICKET_RESOLVED: 'Ticket resolved',
  TICKET_CONFIRMED: 'Ticket confirmed',
  TICKET_REOPENED: 'Ticket reopened',
  TICKET_AUTO_CLOSED: 'Ticket closed automatically',
  ATTACHMENT_DOWNLOADED: 'File downloaded',
  CONTENT_REDACTED: 'Content removed',
};

const DAY = 86_400_000;
const many = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (v) =>
      v === undefined ? undefined : (Array.isArray(v) ? v : String(v).split(',')).filter(Boolean),
    z.array(item).optional(),
  );

/** GET /audit: a required Manila date range of at most 366 days, plus indexed filters (US7). */
export const auditQuery = pageQuery
  .extend({
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
    from: z.iso.date({ message: 'Choose a start date.' }),
    to: z.iso.date({ message: 'Choose an end date.' }),
    action: many(z.enum(AUDIT_ACTIONS)),
    actor: z.string().trim().min(2).max(100).optional(),
    targetType: z.string().trim().max(50).optional(),
    targetId: z.string().trim().max(100).optional(),
  })
  .superRefine((q, ctx) => {
    const days = (Date.parse(q.to) - Date.parse(q.from)) / DAY;
    if (days < 0)
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'The end date must be on or after the start date.',
      });
    else if (days > 366)
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'Choose a range of up to 366 days.' });
  });
export type AuditQuery = z.infer<typeof auditQuery>;
