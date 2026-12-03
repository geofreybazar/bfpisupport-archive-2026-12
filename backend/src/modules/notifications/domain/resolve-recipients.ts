import type { NotificationType } from '@isupport/shared';

// Who hears about what (contracts/notification-events.md, FR-040–FR-042). Pure; the service loads the
// participants, this decides.

export interface Participants {
  actorId: string | null;
  requesterId: string | null;
  assigneeId: string | null;
  /** reassign: the person the ticket moved away from. */
  previousAssigneeId?: string | null;
  /** Members of the ticket's current team (leads are members). */
  teamMemberIds: string[];
  teamLeadId: string | null;
  /** Triage Officers whose office subtree contains the ticket's office. */
  triageOfficerIds: string[];
  /** escalate to another team: that team's members. */
  newTeamMemberIds?: string[];
  /** A deactivated user's open work: the leads of each affected team. */
  affectedLeadIds?: string[];
  /** ACCOUNT_*: the account holder. */
  accountHolderId?: string | null;
  /** Users with status ACTIVE among all of the above. */
  active: ReadonlySet<string>;
  /** The trigger was an internal note: the requester must not hear of it (FR-041). */
  internal?: boolean;
}

type Ids = (string | null | undefined)[];

const RULES: Record<NotificationType, (p: Participants) => Ids> = {
  TICKET_RECEIVED: (p) => [p.requesterId],
  TICKET_ROUTED_TO_TEAM: (p) => p.teamMemberIds,
  TICKET_NEEDS_TRIAGE: (p) => p.triageOfficerIds,
  TICKET_ASSIGNED: (p) => (p.assigneeId ? [p.assigneeId] : p.teamMemberIds),
  TICKET_REASSIGNED_AWAY: (p) => [p.previousAssigneeId],
  TICKET_STATUS_CHANGED: (p) => [p.requesterId],
  TICKET_PUBLIC_REPLY: (p) => [p.requesterId],
  TICKET_REQUESTER_REPLY: (p) => (p.assigneeId ? [p.assigneeId] : p.teamMemberIds),
  TICKET_RESOLVED: (p) => [p.requesterId],
  TICKET_REOPENED: (p) => [p.assigneeId, p.teamLeadId],
  TICKET_ESCALATED: (p) => [p.teamLeadId, p.assigneeId, ...(p.newTeamMemberIds ?? [])],
  TICKET_PENDING_REMINDER: (p) => [p.requesterId],
  TICKET_AUTO_CLOSED: (p) => [p.requesterId],
  ASSIGNMENTS_NEED_REASSIGNMENT: (p) => p.affectedLeadIds ?? [],
  ACCOUNT_PASSWORD_SET_LINK: (p) => [p.accountHolderId],
  ACCOUNT_PASSWORD_RESET_LINK: (p) => [p.accountHolderId],
  ACCOUNT_PASSWORD_CHANGED: (p) => [p.accountHolderId],
  ACCOUNT_LOCKED: (p) => [p.accountHolderId],
};

export const isAccountEvent = (type: NotificationType) => type.startsWith('ACCOUNT_');

/**
 * Receipts the actor must get even though they caused them: account emails (transactional) and the
 * submission receipt with the reference number (quickstart V1).
 */
const TO_ACTOR_TOO = (type: NotificationType) => isAccountEvent(type) || type === 'TICKET_RECEIVED';

export function resolveRecipients(type: NotificationType, p: Participants): string[] {
  const ids = RULES[type](p).filter(
    (id): id is string =>
      !!id &&
      p.active.has(id) &&
      (TO_ACTOR_TOO(type) || id !== p.actorId) &&
      !(p.internal && id === p.requesterId),
  );
  return [...new Set(ids)];
}
