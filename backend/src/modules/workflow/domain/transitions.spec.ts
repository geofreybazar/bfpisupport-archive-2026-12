import { TICKET_STATUSES, type TicketStatus } from '@isupport/shared';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../common/errors/api-error.js';
import { ACTIONS, RELATIONS, assertTransition, type Action, type Relation } from './transitions.js';

// authorization-matrix.md §3, transcribed independently of transitions.ts so the test checks the code
// against the contract. "same" means the status does not change.
const OPEN: TicketStatus[] = [
  'SUBMITTED',
  'ASSIGNED',
  'IN_PROGRESS',
  'PENDING_USER_RESPONSE',
  'RESOLVED',
];
const MATRIX: Record<Action, { from: TicketStatus[]; who: Relation[]; to: TicketStatus | 'same' }> =
  {
    assign: { from: ['SUBMITTED'], who: ['teamLead', 'triage'], to: 'ASSIGNED' },
    reassign: {
      from: ['ASSIGNED', 'IN_PROGRESS', 'PENDING_USER_RESPONSE'],
      who: ['teamLead', 'triage'],
      to: 'same',
    },
    escalate: { from: OPEN, who: ['assignee', 'teamLead', 'triage'], to: 'same' },
    setPriority: { from: OPEN, who: ['assignee', 'teamLead', 'triage'], to: 'same' },
    reclassify: { from: OPEN, who: ['teamLead', 'triage'], to: 'same' },
    reject: { from: ['SUBMITTED', 'ASSIGNED'], who: ['teamLead', 'triage'], to: 'REJECTED' },
    start: { from: ['ASSIGNED'], who: ['assignee', 'teamLead'], to: 'IN_PROGRESS' },
    awaitRequester: { from: ['IN_PROGRESS'], who: ['assignee'], to: 'PENDING_USER_RESPONSE' },
    resume: { from: ['PENDING_USER_RESPONSE'], who: ['assignee', 'system'], to: 'IN_PROGRESS' },
    resolve: { from: ['IN_PROGRESS'], who: ['assignee', 'teamLead'], to: 'RESOLVED' },
    confirm: { from: ['RESOLVED'], who: ['requester'], to: 'CLOSED' },
    reopen: { from: ['RESOLVED'], who: ['requester'], to: 'IN_PROGRESS' },
    autoClose: { from: ['RESOLVED'], who: ['system'], to: 'CLOSED' },
    autoClosePending: { from: ['PENDING_USER_RESPONSE'], who: ['system'], to: 'CLOSED' },
  };

const outcome = (fn: () => unknown) => {
  try {
    return fn();
  } catch (e) {
    return e instanceof ApiError ? e.code : e;
  }
};

describe('ticket transitions (FR-030, FR-031, authorization-matrix §3)', () => {
  it('covers exactly the actions in the matrix', () => {
    expect([...ACTIONS].sort()).toEqual(Object.keys(MATRIX).sort());
  });

  const cases = ACTIONS.flatMap((action) =>
    TICKET_STATUSES.flatMap((status) => RELATIONS.map((rel) => [action, status, rel] as const)),
  );

  it.each(cases)('%s from %s by %s', (action, status, rel) => {
    const row = MATRIX[action];
    const expected = !row.who.includes(rel)
      ? 'FORBIDDEN'
      : !row.from.includes(status)
        ? 'INVALID_TRANSITION'
        : row.to === 'same'
          ? status
          : row.to;
    expect(outcome(() => assertTransition(action, status, new Set([rel])))).toBe(expected);
  });

  it('allows an action when any of several relations qualifies', () => {
    expect(
      assertTransition('start', 'ASSIGNED', new Set<Relation>(['requester', 'teamLead'])),
    ).toBe('IN_PROGRESS');
  });

  it('refuses everyone with no relation', () => {
    expect(outcome(() => assertTransition('assign', 'SUBMITTED', new Set()))).toBe('FORBIDDEN');
  });
});

describe('actorRelations', () => {
  const actor = (userId: string, roles: string[] = [], officePath = '/1/2/') =>
    ({ userId, roles, officePath, teamIds: [] }) as never;
  const ticket = {
    requesterId: 'req',
    assigneeId: 'agent',
    team: { leadUserId: 'lead' },
    office: { path: '/1/2/4/' },
  };

  it('derives each relation from the ticket, not from roles alone', async () => {
    const { actorRelations } = await import('./transitions.js');
    expect([...actorRelations(actor('req'), ticket)]).toEqual(['requester']);
    expect([...actorRelations(actor('agent', ['SUPPORT_AGENT']), ticket)]).toEqual(['assignee']);
    expect([...actorRelations(actor('lead', ['TEAM_LEAD']), ticket)]).toEqual(['teamLead']);
    // A Team Lead of another team has no relation.
    expect([...actorRelations(actor('other', ['TEAM_LEAD']), ticket)]).toEqual([]);
    expect([...actorRelations(actor('t', ['TRIAGE_OFFICER'], '/1/'), ticket)]).toEqual(['triage']);
    expect([...actorRelations(actor('t', ['TRIAGE_OFFICER'], '/1/5/'), ticket)]).toEqual([]);
  });
});
