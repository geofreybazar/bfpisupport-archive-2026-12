import { OPEN_TICKET_STATUSES, type TicketStatus } from '@isupport/shared';
import { ApiError } from '../../../common/errors/api-error.js';
import type { Actor } from '../../../common/security/actor.js';

// The ticket state machine and who may drive it (FR-030, FR-031, R-14, authorization-matrix §3). Pure.

export const RELATIONS = ['assignee', 'teamLead', 'triage', 'requester', 'system'] as const;
export type Relation = (typeof RELATIONS)[number];

interface Rule {
  from: readonly TicketStatus[];
  who: readonly Relation[];
  /** Omitted: the status stays the same. */
  to?: TicketStatus;
}

const OPEN = OPEN_TICKET_STATUSES;

export const TRANSITIONS = {
  assign: { from: ['SUBMITTED'], who: ['teamLead', 'triage'], to: 'ASSIGNED' },
  reassign: {
    from: ['ASSIGNED', 'IN_PROGRESS', 'PENDING_USER_RESPONSE'],
    who: ['teamLead', 'triage'],
  },
  escalate: { from: OPEN, who: ['assignee', 'teamLead', 'triage'] },
  setPriority: { from: OPEN, who: ['assignee', 'teamLead', 'triage'] },
  reclassify: { from: OPEN, who: ['teamLead', 'triage'] },
  reject: { from: ['SUBMITTED', 'ASSIGNED'], who: ['teamLead', 'triage'], to: 'REJECTED' },
  start: { from: ['ASSIGNED'], who: ['assignee', 'teamLead'], to: 'IN_PROGRESS' },
  awaitRequester: { from: ['IN_PROGRESS'], who: ['assignee'], to: 'PENDING_USER_RESPONSE' },
  // The system resumes when the requester replies (T106).
  resume: { from: ['PENDING_USER_RESPONSE'], who: ['assignee', 'system'], to: 'IN_PROGRESS' },
  resolve: { from: ['IN_PROGRESS'], who: ['assignee', 'teamLead'], to: 'RESOLVED' },
  confirm: { from: ['RESOLVED'], who: ['requester'], to: 'CLOSED' },
  reopen: { from: ['RESOLVED'], who: ['requester'], to: 'IN_PROGRESS' },
  autoClose: { from: ['RESOLVED'], who: ['system'], to: 'CLOSED' },
  autoClosePending: { from: ['PENDING_USER_RESPONSE'], who: ['system'], to: 'CLOSED' },
} as const satisfies Record<string, Rule>;

export type Action = keyof typeof TRANSITIONS;
export const ACTIONS = Object.keys(TRANSITIONS) as Action[];

export interface RelationTicket {
  requesterId: string;
  assigneeId: string | null;
  team: { leadUserId: string | null } | null;
  office: { path: string };
}

/** The actor's relations to a ticket. "teamLead" is the lead of the ticket's current team. */
export function actorRelations(actor: Actor, t: RelationTicket): Set<Relation> {
  const r = new Set<Relation>();
  if (t.requesterId === actor.userId) r.add('requester');
  if (t.assigneeId === actor.userId) r.add('assignee');
  if (t.team?.leadUserId === actor.userId) r.add('teamLead');
  if (actor.roles.includes('TRIAGE_OFFICER') && t.office.path.startsWith(actor.officePath))
    r.add('triage');
  return r;
}

/** Returns the status after `action`, or throws 403 (no allowed relation) or 409 (wrong status). */
export function assertTransition(
  action: Action,
  status: TicketStatus,
  relations: ReadonlySet<Relation>,
): TicketStatus {
  const rule: Rule = TRANSITIONS[action];
  if (!rule.who.some((w) => relations.has(w))) {
    throw new ApiError('FORBIDDEN', 'You cannot do that on this ticket.');
  }
  if (!rule.from.includes(status)) {
    throw new ApiError('INVALID_TRANSITION', 'This ticket is not in a state that allows that.');
  }
  return rule.to ?? status;
}
