import type { Role } from '@isupport/shared';
import { describe, expect, it } from 'vitest';
import type { Actor } from '../../../common/security/actor.js';
import {
  canSeeTicket,
  seesStaffView,
  ticketVisibilityWhere,
  type VisibleTicket,
} from './ticket-visibility.js';

// Offices: NHQ /1/ → Region 1 /1/2/ → Station /1/2/4/; Region 2 /1/5/.
const actor = (
  userId: string,
  roles: Role[],
  officePath = '/1/2/',
  teamIds: number[] = [],
): Actor => ({
  userId,
  familyId: 'f',
  officeId: Number(officePath.split('/').at(-2)),
  officePath,
  roles: ['REQUESTER', ...roles],
  permissions: new Set(),
  teamIds,
  mustChangePassword: false,
  mfaEnrollmentRequired: false,
});

// A Region 1 station ticket, filed by "req", handled by team 7, for a system owned by office 2.
const ticket: VisibleTicket = {
  requesterId: 'req',
  teamId: 7,
  office: { path: '/1/2/4/' },
  system: { ownerOfficeId: 2 },
};

/** Evaluates the narrow `where` shape that ticketVisibilityWhere produces, for parity checks. */
function matches(where: ReturnType<typeof ticketVisibilityWhere>, t: VisibleTicket): boolean {
  return where.OR.some((c) => {
    if ('requesterId' in c) return c.requesterId === t.requesterId;
    if ('teamId' in c) return t.teamId !== null && c.teamId.in.includes(t.teamId);
    if ('office' in c) return t.office.path.startsWith(c.office.path.startsWith);
    if ('system' in c) return t.system?.ownerOfficeId === c.system.ownerOfficeId;
    throw new Error(`unexpected clause ${JSON.stringify(c)}`);
  });
}

const CASES: [name: string, a: Actor, sees: boolean, staff: boolean][] = [
  ['the requester', actor('req', []), true, false],
  ['a member of the ticket team', actor('m', ['SUPPORT_AGENT'], '/1/5/', [7]), true, true],
  [
    'a lead of the ticket team (leads are members)',
    actor('l', ['TEAM_LEAD'], '/1/5/', [7]),
    true,
    true,
  ],
  ['an agent of another team', actor('a', ['SUPPORT_AGENT'], '/1/2/', [8]), false, false],
  [
    'a triage officer whose subtree holds the office',
    actor('t', ['TRIAGE_OFFICER'], '/1/2/'),
    true,
    true,
  ],
  ['a triage officer at NHQ', actor('t', ['TRIAGE_OFFICER'], '/1/'), true, true],
  ['a triage officer in another region', actor('t', ['TRIAGE_OFFICER'], '/1/5/'), false, false],
  [
    'a triage officer below the ticket office',
    actor('t', ['TRIAGE_OFFICER'], '/1/2/4/9/'),
    false,
    false,
  ],
  ['the system owner office (with the role)', actor('o', ['SYSTEM_OWNER'], '/1/2/'), true, true],
  ['a system owner of another office', actor('o', ['SYSTEM_OWNER'], '/1/5/'), false, false],
  ['an administrator in scope', actor('ad', ['ADMINISTRATOR'], '/1/'), true, true],
  ['management in scope', actor('mg', ['MANAGEMENT'], '/1/2/'), true, true],
  ['an auditor in scope', actor('au', ['AUDITOR'], '/1/2/'), true, true],
  ['an administrator out of scope', actor('ad', ['ADMINISTRATOR'], '/1/5/'), false, false],
  // FR-069: nobody else, including a same-office colleague or a supervisor-looking role without relation.
  ['a same-office colleague (requester only)', actor('c', [], '/1/2/4/'), false, false],
  [
    'an agent in the same office with no team',
    actor('c', ['SUPPORT_AGENT'], '/1/2/4/'),
    false,
    false,
  ],
  [
    'a team lead in the same office of another team',
    actor('c', ['TEAM_LEAD'], '/1/2/4/', [9]),
    false,
    false,
  ],
];

describe('ticket visibility (FR-069, R-08, authorization-matrix §2)', () => {
  it.each(CASES)('%s', (_name, a, sees, staff) => {
    expect(canSeeTicket(a, ticket)).toBe(sees);
    expect(matches(ticketVisibilityWhere(a), ticket)).toBe(sees);
    expect(seesStaffView(a, ticket)).toBe(staff);
  });

  it('gives a requester who also handles the ticket the staff view', () => {
    const both = actor('req', ['SUPPORT_AGENT'], '/1/5/', [7]);
    expect(seesStaffView(both, ticket)).toBe(true);
  });

  it('handles an unassigned ticket with no system ("I\'m not sure")', () => {
    const triage: VisibleTicket = { ...ticket, teamId: null, system: null };
    expect(canSeeTicket(actor('m', ['SUPPORT_AGENT'], '/1/5/', [7]), triage)).toBe(false);
    expect(canSeeTicket(actor('o', ['SYSTEM_OWNER'], '/1/2/'), triage)).toBe(false);
    expect(canSeeTicket(actor('t', ['TRIAGE_OFFICER'], '/1/'), triage)).toBe(true);
  });

  it('omits the team clause for an actor in no team, so the query stays index-friendly', () => {
    expect(ticketVisibilityWhere(actor('x', [])).OR).toEqual([{ requesterId: 'x' }]);
  });
});
