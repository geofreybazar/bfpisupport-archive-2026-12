// Domain enums, mirrored by PostgreSQL enums in backend/prisma (data-model §1–4).
const values = <const T extends readonly [string, ...string[]]>(...v: T) => v;

export const ROLES = values(
  'REQUESTER',
  'TRIAGE_OFFICER',
  'SUPPORT_AGENT',
  'TEAM_LEAD',
  'SYSTEM_OWNER',
  'ADMINISTRATOR',
  'MANAGEMENT',
  'AUDITOR',
);
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  REQUESTER: 'Requester',
  TRIAGE_OFFICER: 'Triage Officer',
  SUPPORT_AGENT: 'Support Agent',
  TEAM_LEAD: 'Team Lead',
  SYSTEM_OWNER: 'System Owner',
  ADMINISTRATOR: 'Administrator',
  MANAGEMENT: 'Management',
  AUDITOR: 'Auditor',
};

export const OFFICE_LEVELS = values(
  'NHQ',
  'REGIONAL',
  'DISTRICT_PROVINCIAL',
  'CITY_MUNICIPAL_STATION',
);
export type OfficeLevel = (typeof OFFICE_LEVELS)[number];
export const OFFICE_LEVEL_LABELS: Record<OfficeLevel, string> = {
  NHQ: 'National Headquarters',
  REGIONAL: 'Regional Office',
  DISTRICT_PROVINCIAL: 'District/Provincial Office',
  CITY_MUNICIPAL_STATION: 'City/Municipal Fire Station',
};

export const USER_STATUSES = values('ACTIVE', 'DEACTIVATED');
export type UserStatus = (typeof USER_STATUSES)[number];

export const TICKET_STATUSES = values(
  'SUBMITTED',
  'ASSIGNED',
  'IN_PROGRESS',
  'PENDING_USER_RESPONSE',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
);
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const OPEN_TICKET_STATUSES: readonly TicketStatus[] = TICKET_STATUSES.filter(
  (s) => s !== 'CLOSED' && s !== 'REJECTED',
);

export const PRIORITIES = values('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
export type Priority = (typeof PRIORITIES)[number];

export const HANDLING_TYPES = values('INCIDENT', 'REQUEST', 'INQUIRY');
export type HandlingType = (typeof HANDLING_TYPES)[number];

export const MESSAGE_KINDS = values('PUBLIC_REPLY', 'INTERNAL_NOTE');
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const REJECTION_REASONS = values(
  'DUPLICATE',
  'OUT_OF_SCOPE',
  'INSUFFICIENT_INFORMATION',
  'SPAM',
  'OTHER',
);
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const TICKET_EVENT_TYPES = values(
  'SUBMITTED',
  'ROUTED',
  'ASSIGNED',
  'REASSIGNED',
  'PRIORITY_CHANGED',
  'CATEGORY_CHANGED',
  'SYSTEM_CHANGED',
  'STATUS_CHANGED',
  'ESCALATED',
  'REOPENED',
  'AUTO_CLOSED',
  'MESSAGE_ADDED',
  'ATTACHMENT_ADDED',
  'LINKED',
  'REDACTED',
);
export type TicketEventType = (typeof TICKET_EVENT_TYPES)[number];

// contracts/notification-events.md (P1 events; SLA events arrive with P2).
export const NOTIFICATION_TYPES = values(
  'TICKET_RECEIVED',
  'TICKET_ROUTED_TO_TEAM',
  'TICKET_NEEDS_TRIAGE',
  'TICKET_ASSIGNED',
  'TICKET_REASSIGNED_AWAY',
  'TICKET_STATUS_CHANGED',
  'TICKET_PUBLIC_REPLY',
  'TICKET_REQUESTER_REPLY',
  'TICKET_RESOLVED',
  'TICKET_REOPENED',
  'TICKET_ESCALATED',
  'TICKET_PENDING_REMINDER',
  'TICKET_AUTO_CLOSED',
  'ASSIGNMENTS_NEED_REASSIGNMENT',
  'ACCOUNT_PASSWORD_SET_LINK',
  'ACCOUNT_PASSWORD_RESET_LINK',
  'ACCOUNT_PASSWORD_CHANGED',
  'ACCOUNT_LOCKED',
);
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
