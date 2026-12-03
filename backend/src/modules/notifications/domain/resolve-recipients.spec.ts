import { describe, expect, it } from 'vitest';
import { resolveRecipients, type Participants } from './resolve-recipients.js';

// contracts/notification-events.md, row by row.
const base: Participants = {
  actorId: 'actor',
  requesterId: 'req',
  assigneeId: 'agent',
  previousAssigneeId: 'old',
  teamMemberIds: ['agent', 'm2', 'lead'],
  teamLeadId: 'lead',
  triageOfficerIds: ['t1', 't2'],
  newTeamMemberIds: ['x1', 'x2'],
  affectedLeadIds: ['lead', 'lead2'],
  accountHolderId: 'holder',
  active: new Set([
    'actor',
    'req',
    'agent',
    'old',
    'm2',
    'lead',
    't1',
    't2',
    'x1',
    'x2',
    'lead2',
    'holder',
  ]),
};
const r = (type: Parameters<typeof resolveRecipients>[0], p: Partial<Participants> = {}) =>
  resolveRecipients(type, { ...base, ...p }).sort();

describe('resolveRecipients (FR-040–FR-042)', () => {
  it.each([
    ['TICKET_RECEIVED', ['req']],
    ['TICKET_ROUTED_TO_TEAM', ['agent', 'lead', 'm2']],
    ['TICKET_NEEDS_TRIAGE', ['t1', 't2']],
    ['TICKET_ASSIGNED', ['agent']],
    ['TICKET_REASSIGNED_AWAY', ['old']],
    ['TICKET_STATUS_CHANGED', ['req']],
    ['TICKET_PUBLIC_REPLY', ['req']],
    ['TICKET_REQUESTER_REPLY', ['agent']],
    ['TICKET_RESOLVED', ['req']],
    ['TICKET_REOPENED', ['agent', 'lead']],
    ['TICKET_ESCALATED', ['agent', 'lead', 'x1', 'x2']],
    ['TICKET_PENDING_REMINDER', ['req']],
    ['TICKET_AUTO_CLOSED', ['req']],
    ['ASSIGNMENTS_NEED_REASSIGNMENT', ['lead', 'lead2']],
    ['ACCOUNT_PASSWORD_SET_LINK', ['holder']],
  ] as const)('%s → %j', (type, expected) => {
    expect(r(type)).toEqual([...expected].sort());
  });

  it("sends an unassigned ticket's assignment and requester replies to the whole team", () => {
    expect(r('TICKET_ASSIGNED', { assigneeId: null })).toEqual(['agent', 'lead', 'm2']);
    expect(r('TICKET_REQUESTER_REPLY', { assigneeId: null })).toEqual(['agent', 'lead', 'm2']);
  });

  it('never notifies the actor', () => {
    expect(r('TICKET_ROUTED_TO_TEAM', { actorId: 'm2' })).toEqual(['agent', 'lead']);
    expect(r('TICKET_STATUS_CHANGED', { actorId: 'req' })).toEqual([]);
  });

  it('still sends the submission receipt to the requester who submitted (quickstart V1)', () => {
    expect(r('TICKET_RECEIVED', { actorId: 'req' })).toEqual(['req']);
  });

  it('drops deactivated users', () => {
    expect(r('TICKET_NEEDS_TRIAGE', { active: new Set(['t1']) })).toEqual(['t1']);
  });

  it('never tells the requester about an internal note', () => {
    expect(r('TICKET_PUBLIC_REPLY', { internal: true })).toEqual([]);
    expect(r('TICKET_REOPENED', { internal: true, requesterId: 'agent' })).toEqual(['lead']);
  });

  it('de-duplicates: one notification per person per event', () => {
    expect(r('TICKET_REOPENED', { assigneeId: 'lead' })).toEqual(['lead']);
  });

  it('sends account emails to the holder even when they did it themselves', () => {
    expect(r('ACCOUNT_PASSWORD_CHANGED', { actorId: 'holder' })).toEqual(['holder']);
  });
});
