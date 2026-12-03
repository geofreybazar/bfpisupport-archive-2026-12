import type { NotificationType } from '@isupport/shared';

/** Short event labels for emails and the bell (W15). Never include ticket content (FR-042). */
export const EVENT_LABELS: Record<NotificationType, string> = {
  TICKET_RECEIVED: 'Ticket received',
  TICKET_ROUTED_TO_TEAM: 'New ticket for your team',
  TICKET_NEEDS_TRIAGE: 'New ticket to triage',
  TICKET_ASSIGNED: 'Assigned to you',
  TICKET_REASSIGNED_AWAY: 'Reassigned to someone else',
  TICKET_STATUS_CHANGED: 'Status changed',
  TICKET_PUBLIC_REPLY: 'Support replied',
  TICKET_REQUESTER_REPLY: 'The requester replied',
  TICKET_RESOLVED: 'Resolved, please confirm',
  TICKET_REOPENED: 'Reopened by the requester',
  TICKET_ESCALATED: 'Escalated',
  TICKET_PENDING_REMINDER: 'Waiting for your reply; closes soon',
  TICKET_AUTO_CLOSED: 'Closed automatically',
  ASSIGNMENTS_NEED_REASSIGNMENT: 'Tickets need reassignment',
  ACCOUNT_PASSWORD_SET_LINK: 'Set your iSUPPORT password',
  ACCOUNT_PASSWORD_RESET_LINK: 'Reset your iSUPPORT password',
  ACCOUNT_PASSWORD_CHANGED: 'Your password was changed',
  ACCOUNT_LOCKED: 'Your account was locked',
};

/** Types that also send an email in P1 (contracts/notification-events.md, "Email" column). */
export const EMAILED = (type: NotificationType) => type !== 'TICKET_REASSIGNED_AWAY';
