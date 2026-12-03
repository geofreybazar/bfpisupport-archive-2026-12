import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SettingsService } from '../../../src/modules/settings/settings.service.js';
import {
  createCatalog,
  createOffice,
  createTeam,
  createUser,
  signInAs,
  startHarness,
  type Client,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let requester: Client;
let triage: Client;
let otherRegionTriage: Client;
let lead: Client;
let agent: Client;
let agentId: string;
let outsiderId: string;
let auditor: Client;
let team: { id: number; name: string };
let team2: { id: number; name: string };
let routed: Awaited<ReturnType<typeof createCatalog>>;
let unrouted: Awaited<ReturnType<typeof createCatalog>>;

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma, undefined, 'NHQ');
  const r1 = await createOffice(h.prisma, nhq, 'Region 1');
  const r2 = await createOffice(h.prisma, nhq, 'Region 2');
  const agentUser = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
  agentId = agentUser.id;
  const leadUser = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
  outsiderId = (await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT'])).id;
  team = await createTeam(h.prisma, nhq.id, [agentUser.id, leadUser.id]);
  await h.prisma.supportTeam.update({ where: { id: team.id }, data: { leadUserId: leadUser.id } });
  team2 = await createTeam(h.prisma, nhq.id, [outsiderId]);
  routed = await createCatalog(h.prisma, nhq.id, team.id);
  unrouted = await createCatalog(h.prisma, nhq.id, null);
  requester = await signInAs(h, (await createUser(h.prisma, r1.id)).email);
  triage = await signInAs(h, (await createUser(h.prisma, r1.id, ['TRIAGE_OFFICER'])).email);
  otherRegionTriage = await signInAs(
    h,
    (await createUser(h.prisma, r2.id, ['TRIAGE_OFFICER'])).email,
  );
  lead = await signInAs(h, leadUser.email);
  agent = await signInAs(h, agentUser.email);
  auditor = await signInAs(h, (await createUser(h.prisma, r1.id, ['AUDITOR'])).email);
  await h.prisma.setting.create({
    data: { key: 'ticket.submissionRateLimitPerHour', value: 1000 },
  });
  h.app.get(SettingsService).invalidate();
});
afterAll(() => h.app.close());

/** Files a ticket as the requester; `toTriage` uses a system with no default team. */
async function file(toTriage = true, subject = 'Payroll page shows an error') {
  const c = toTriage ? unrouted : routed;
  const res = await requester.post('/tickets', {
    categoryId: c.category.id,
    systemId: c.system.id,
    subject,
    description: 'The payroll page shows error 500 when I open my payslip.',
    attachmentIds: [],
  });
  expect(res.status).toBe(201);
  return res.body.referenceNumber as string;
}
const row = (ref: string) => h.prisma.ticket.findUniqueOrThrow({ where: { referenceNumber: ref } });

describe('assign (FR-020, FR-031)', () => {
  it('lets triage in scope assign a team, an assignee and a priority', async () => {
    const ref = await file();
    const res = await triage.post(`/tickets/${ref}/actions/assign`, {
      expectedVersion: 1,
      teamId: team.id,
      assigneeId: agentId,
      priority: 'HIGH',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ASSIGNED',
      priority: 'HIGH',
      version: 2,
      team: { id: team.id },
      assignee: { id: agentId },
      needsTriage: false,
    });
    const t = await h.prisma.ticket.findUniqueOrThrow({
      where: { referenceNumber: ref },
      include: { events: true },
    });
    expect(t.events.find((e) => e.type === 'ASSIGNED')).toMatchObject({
      fromStatus: 'SUBMITTED',
      toStatus: 'ASSIGNED',
      visibleToRequester: true,
    });
    expect(
      await h.prisma.auditEntry.count({ where: { action: 'TICKET_ASSIGNED', targetId: t.id } }),
    ).toBe(1);
  });

  it('lets the lead of the routed team assign within the team', async () => {
    const ref = await file(false);
    const res = await lead.post(`/tickets/${ref}/actions/assign`, {
      expectedVersion: 1,
      teamId: team.id,
      assigneeId: agentId,
      priority: 'MEDIUM',
    });
    expect(res.status).toBe(200);
  });

  it('refuses an assignee who is not a member of the team', async () => {
    const ref = await file();
    const res = await triage.post(`/tickets/${ref}/actions/assign`, {
      expectedVersion: 1,
      teamId: team.id,
      assigneeId: outsiderId,
      priority: 'LOW',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.fields[0].path).toBe('assigneeId');
  });

  it('denies an agent and a requester, leaving the ticket unchanged', async () => {
    const ref = await file(false);
    const body = { expectedVersion: 1, teamId: team.id, assigneeId: null, priority: 'LOW' };
    expect((await agent.post(`/tickets/${ref}/actions/assign`, body)).status).toBe(403);
    expect((await requester.post(`/tickets/${ref}/actions/assign`, body)).status).toBe(403);
    expect(await row(ref)).toMatchObject({ status: 'SUBMITTED', version: 1, priority: null });
  });

  it('returns 404 to a triage officer of another region', async () => {
    const ref = await file();
    const res = await otherRegionTriage.post(`/tickets/${ref}/actions/assign`, {
      expectedVersion: 1,
      teamId: team.id,
      assigneeId: null,
      priority: 'LOW',
    });
    expect(res.status).toBe(404);
  });

  it('returns 409 TICKET_CHANGED with the current ticket on a stale version', async () => {
    const ref = await file();
    await triage.post(`/tickets/${ref}/actions/set-priority`, {
      expectedVersion: 1,
      priority: 'LOW',
    });
    const res = await triage.post(`/tickets/${ref}/actions/assign`, {
      expectedVersion: 1,
      teamId: team.id,
      assigneeId: null,
      priority: 'HIGH',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TICKET_CHANGED');
    expect(res.body.error.current).toMatchObject({ referenceNumber: ref, version: 2 });
    expect(await row(ref)).toMatchObject({ status: 'SUBMITTED', priority: 'LOW' });
  });

  it('reports TICKET_CHANGED, not a status error, when a second person assigns a stale copy', async () => {
    const ref = await file();
    const body = { expectedVersion: 1, teamId: team.id, assigneeId: null, priority: 'LOW' };
    expect((await triage.post(`/tickets/${ref}/actions/assign`, body)).status).toBe(200);
    const second = await lead.post(`/tickets/${ref}/actions/assign`, body);
    expect(second.body.error.code).toBe('TICKET_CHANGED');
    expect(second.body.error.current).toMatchObject({ status: 'ASSIGNED', version: 2 });
  });

  it('returns 409 INVALID_TRANSITION when the ticket is already assigned', async () => {
    const ref = await file();
    const body = { teamId: team.id, assigneeId: null, priority: 'LOW' };
    await triage.post(`/tickets/${ref}/actions/assign`, { ...body, expectedVersion: 1 });
    const again = await triage.post(`/tickets/${ref}/actions/assign`, {
      ...body,
      expectedVersion: 2,
    });
    expect(again.body.error.code).toBe('INVALID_TRANSITION');
  });
});

describe('set-priority and reclassify (FR-020, FR-021, FR-023)', () => {
  it('lets the assignee set the priority but not an unrelated agent', async () => {
    const ref = await file();
    await triage.post(`/tickets/${ref}/actions/assign`, {
      expectedVersion: 1,
      teamId: team.id,
      assigneeId: agentId,
      priority: 'LOW',
    });
    const outsider = await signInAs(
      h,
      (await h.prisma.user.findUniqueOrThrow({ where: { id: outsiderId } })).email,
    );
    expect(
      (
        await outsider.post(`/tickets/${ref}/actions/set-priority`, {
          expectedVersion: 2,
          priority: 'HIGH',
        })
      ).status,
    ).toBe(404);
    const res = await agent.post(`/tickets/${ref}/actions/set-priority`, {
      expectedVersion: 2,
      priority: 'CRITICAL',
    });
    expect(res.status).toBe(200);
    expect(res.body.priority).toBe('CRITICAL');
  });

  it('changes the system, keeps the team, and records the change with the new name', async () => {
    const ref = await file();
    const res = await triage.post(`/tickets/${ref}/actions/reclassify`, {
      expectedVersion: 1,
      systemId: routed.system.id,
    });
    expect(res.status).toBe(200);
    const t = await h.prisma.ticket.findUniqueOrThrow({
      where: { referenceNumber: ref },
      include: { events: true },
    });
    expect(t).toMatchObject({ systemId: routed.system.id, systemNameSnapshot: routed.system.name });
    expect(t.events.some((e) => e.type === 'SYSTEM_CHANGED')).toBe(true);
    expect(
      (
        await agent.post(`/tickets/${ref}/actions/reclassify`, {
          expectedVersion: 2,
          categoryId: 1,
        })
      ).status,
    ).toBe(403);
  });
});

describe('reject and links (FR-024)', () => {
  it('rejects as a duplicate, links both tickets, and shows the requester the reason', async () => {
    const original = await file(true, 'Payroll payslip error 500');
    const dup = await file(true, 'Payslip error again');
    const res = await triage.post(`/tickets/${dup}/actions/reject`, {
      expectedVersion: 1,
      reason: 'DUPLICATE',
      note: 'Already being handled.',
      duplicateOfReference: original.toLowerCase(),
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('REJECTED');

    const link = await h.prisma.ticketLink.findFirstOrThrow({
      where: { from: { referenceNumber: dup } },
      include: { to: true },
    });
    expect(link).toMatchObject({ type: 'DUPLICATE_OF', to: { referenceNumber: original } });
    const originalEvents = await h.prisma.ticketEvent.findMany({
      where: { ticket: { referenceNumber: original } },
    });
    expect(originalEvents.some((e) => e.type === 'LINKED')).toBe(true);

    const seen = await requester.get(`/tickets/${dup}`);
    expect(seen.body).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'DUPLICATE',
      rejectionNote: 'Already being handled.',
      duplicateOf: original,
    });
  });

  it('refuses a duplicate of itself, of an unknown ticket, or without the original', async () => {
    const ref = await file();
    const self = await triage.post(`/tickets/${ref}/actions/reject`, {
      expectedVersion: 1,
      reason: 'DUPLICATE',
      duplicateOfReference: ref,
    });
    expect(self.body.error.fields[0].path).toBe('duplicateOfReference');
    const unknown = await triage.post(`/tickets/${ref}/actions/reject`, {
      expectedVersion: 1,
      reason: 'DUPLICATE',
      duplicateOfReference: 'ISP-1999-000001',
    });
    expect(unknown.body.error.fields[0].path).toBe('duplicateOfReference');
    expect(
      (
        await triage.post(`/tickets/${ref}/actions/reject`, {
          expectedVersion: 1,
          reason: 'DUPLICATE',
        })
      ).status,
    ).toBe(400);
  });

  it('cannot reject an In Progress ticket', async () => {
    const ref = await file();
    await h.prisma.ticket.update({
      where: { referenceNumber: ref },
      data: { status: 'IN_PROGRESS' },
    });
    const res = await triage.post(`/tickets/${ref}/actions/reject`, {
      expectedVersion: 1,
      reason: 'SPAM',
    });
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('links two tickets as related, once', async () => {
    const a = await file();
    const b = await file();
    const res = await triage.post(`/tickets/${a}/links`, {
      type: 'RELATED_TO',
      targetReference: b,
    });
    expect(res.status).toBe(201);
    expect(
      (await triage.post(`/tickets/${a}/links`, { type: 'RELATED_TO', targetReference: b })).status,
    ).toBe(409);
    expect(
      (await agent.post(`/tickets/${a}/links`, { type: 'RELATED_TO', targetReference: b })).status,
    ).toBe(403);
  });
});

describe('bulk actions (FR-024, edge case: floods)', () => {
  // @route POST tickets/bulk/reject allowed
  it('rejects many as duplicates, skipping stale and out-of-state items, committing the rest', async () => {
    const original = await file();
    const refs = [await file(), await file(), await file()];
    await h.prisma.ticket.update({ where: { referenceNumber: refs[2]! }, data: { version: 5 } });
    const res = await triage.post('/tickets/bulk/reject', {
      items: refs.map((reference) => ({ reference, expectedVersion: 1 })),
      reason: 'DUPLICATE',
      duplicateOfReference: original,
    });
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([
      { reference: refs[0], ok: true },
      { reference: refs[1], ok: true },
      { reference: refs[2], ok: false, code: 'TICKET_CHANGED', message: expect.any(String) },
    ]);
    expect((await row(refs[0]!)).status).toBe('REJECTED');
    expect((await row(refs[2]!)).status).toBe('SUBMITTED');
    expect(await h.prisma.ticketLink.count({ where: { to: { referenceNumber: original } } })).toBe(
      2,
    );
  });

  // @route POST tickets/bulk/assign allowed scope
  it('assigns many to a team; an out-of-scope ticket is reported as not found', async () => {
    const mine = await file();
    const r2Requester = await signInAs(
      h,
      (
        await createUser(
          h.prisma,
          (await h.prisma.office.findFirstOrThrow({ where: { name: 'Region 2' } })).id,
        )
      ).email,
    );
    const theirs = (
      await r2Requester.post('/tickets', {
        categoryId: unrouted.category.id,
        systemId: unrouted.system.id,
        subject: 'Region 2 printer',
        description: 'The printer in region 2 is down again.',
        attachmentIds: [],
      })
    ).body.referenceNumber as string;
    const res = await triage.post('/tickets/bulk/assign', {
      items: [
        { reference: mine, expectedVersion: 1 },
        { reference: theirs, expectedVersion: 1 },
      ],
      teamId: team2.id,
      priority: 'MEDIUM',
    });
    expect(res.body.results).toEqual([
      { reference: mine, ok: true },
      { reference: theirs, ok: false, code: 'NOT_FOUND', message: expect.any(String) },
    ]);
    expect(await row(mine)).toMatchObject({ status: 'ASSIGNED', teamId: team2.id });
  });

  it('refuses bulk actions without the triage permission', async () => {
    const res = await agent.post('/tickets/bulk/reject', {
      items: [{ reference: 'ISP-2026-000001', expectedVersion: 1 }],
      reason: 'SPAM',
    });
    expect(res.status).toBe(403);
  });
});

describe('GET /tickets (FR-020, FR-052)', () => {
  // @route GET tickets allowed scope
  it('shows triage the untriaged tickets in scope, newest activity first', async () => {
    const ref = await file(true, 'Unique triage subject zebra');
    const res = await triage.get('/tickets?preset=triage');
    expect(res.status).toBe(200);
    expect(res.body.items.every((t: { needsTriage: boolean }) => t.needsTriage)).toBe(true);
    expect(res.body.items.map((t: { referenceNumber: string }) => t.referenceNumber)).toContain(
      ref,
    );
    const elsewhere = await otherRegionTriage.get('/tickets?preset=triage');
    expect(
      elsewhere.body.items.map((t: { referenceNumber: string }) => t.referenceNumber),
    ).not.toContain(ref);
  });

  it('searches by exact reference and by words', async () => {
    const ref = await file(true, 'Quokka sightings form broken');
    const byRef = await triage.get(`/tickets?q=${ref}`);
    expect(byRef.body.items.map((t: { referenceNumber: string }) => t.referenceNumber)).toEqual([
      ref,
    ]);
    const byWord = await triage.get('/tickets?q=quokka');
    expect(byWord.body.total).toBe(1);
  });

  it('gives the agent their queue and an auditor the read-only scoped list', async () => {
    const ref = await file(false);
    await lead.post(`/tickets/${ref}/actions/assign`, {
      expectedVersion: 1,
      teamId: team.id,
      assigneeId: agentId,
      priority: 'LOW',
    });
    const queue = await agent.get('/tickets?preset=queue_me');
    expect(queue.body.items.map((t: { referenceNumber: string }) => t.referenceNumber)).toContain(
      ref,
    );
    expect(
      queue.body.items.every((t: { assignee: { id: string } }) => t.assignee?.id === agentId),
    ).toBe(true);
    const teamQueue = await lead.get(`/tickets?preset=queue_team&status=ASSIGNED`);
    expect(
      teamQueue.body.items.every((t: { team: { id: number } }) => t.team?.id === team.id),
    ).toBe(true);
    expect((await auditor.get('/tickets?preset=all')).status).toBe(200);
    expect((await requester.get('/tickets?preset=all')).status).toBe(403);
  });
});

describe('GET /tickets/:ref/assignable (FR-022, W13)', () => {
  // @route GET tickets/:ref/assignable allowed
  it('lists active teams with their members, open-ticket counts and the system default', async () => {
    const ref = await file(false);
    const res = await triage.get(`/tickets/${ref}/assignable`);
    expect(res.status).toBe(200);
    const t = res.body.find((x: { id: number }) => x.id === team.id);
    expect(t).toMatchObject({ name: team.name, isDefault: true });
    const member = t.members.find((m: { id: string }) => m.id === agentId);
    expect(member).toMatchObject({ name: expect.stringContaining('Test'), isLead: false });
    const open = await h.prisma.ticket.count({
      where: { assigneeId: agentId, status: { notIn: ['CLOSED', 'REJECTED'] } },
    });
    expect(member.openCount).toBe(open);
    expect(t.members.some((m: { isLead: boolean }) => m.isLead)).toBe(true);
  });

  it('is 403 without the assign permission and 404 out of scope', async () => {
    const ref = await file();
    expect((await agent.get(`/tickets/${ref}/assignable`)).status).toBe(403);
    expect((await otherRegionTriage.get(`/tickets/${ref}/assignable`)).status).toBe(404);
  });
});
