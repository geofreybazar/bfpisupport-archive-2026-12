import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SettingsService } from '../../../src/modules/settings/settings.service.js';
import { MailTransport } from '../../../src/modules/notifications/outbox/mail-transport.js';
import { OutboxWorker } from '../../../src/modules/notifications/outbox/outbox.worker.js';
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
let requesterId: string;
let requesterEmail: string;
let agent: Client;
let agentId: string;
let lead: Client;
let leadId: string;
let catalog: Awaited<ReturnType<typeof createCatalog>>;
const MIN = 60_000;

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma, undefined, 'NHQ');
  const a = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
  const l = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
  agentId = a.id;
  leadId = l.id;
  const team = await createTeam(h.prisma, nhq.id, [a.id, l.id]);
  await h.prisma.supportTeam.update({ where: { id: team.id }, data: { leadUserId: l.id } });
  catalog = await createCatalog(h.prisma, nhq.id, team.id);
  const r = await createUser(h.prisma, nhq.id);
  requesterId = r.id;
  requesterEmail = r.email;
  requester = await signInAs(h, r.email);
  agent = await signInAs(h, a.email);
  lead = await signInAs(h, l.email);
  await h.prisma.setting.create({
    data: { key: 'ticket.submissionRateLimitPerHour', value: 1000 },
  });
  h.app.get(SettingsService).invalidate();
});
afterAll(() => h.app.close());
afterEach(() => vi.restoreAllMocks());

async function submit(subject = 'Payslip shows the wrong month') {
  const res = await requester.post('/tickets', {
    categoryId: catalog.category.id,
    systemId: catalog.system.id,
    subject,
    description: 'My payslip for November shows October figures.',
    attachmentIds: [],
  });
  expect(res.status).toBe(201);
  return h.prisma.ticket.findUniqueOrThrow({
    where: { referenceNumber: res.body.referenceNumber },
  });
}
const notes = (userId: string, ticketId: string) =>
  h.prisma.notification.findMany({ where: { userId, ticketId }, orderBy: { createdAt: 'asc' } });

describe('emitting (FR-040–FR-043)', () => {
  it('writes the receipt and the routing notices with minimal emails', async () => {
    const t = await submit('Secret subject words');
    expect((await notes(requesterId, t.id)).map((n) => n.type)).toEqual(['TICKET_RECEIVED']);
    expect((await notes(agentId, t.id)).map((n) => n.type)).toEqual(['TICKET_ROUTED_TO_TEAM']);
    expect((await notes(leadId, t.id)).map((n) => n.type)).toEqual(['TICKET_ROUTED_TO_TEAM']);
    const mail = await h.prisma.emailOutbox.findMany({ where: { ticketId: t.id } });
    expect(mail).toHaveLength(3);
    expect(JSON.stringify(mail.map((m) => m.payload))).not.toMatch(/Secret|payslip/i);
  });

  it('writes nothing when the change does not commit (same transaction)', async () => {
    const t = await submit();
    const stale = await lead.post(`/tickets/${t.referenceNumber}/actions/assign`, {
      expectedVersion: 99,
      teamId: catalog.system.defaultTeamId,
      assigneeId: agentId,
      priority: 'LOW',
    });
    expect(stale.status).toBe(409);
    expect((await notes(agentId, t.id)).map((n) => n.type)).not.toContain('TICKET_ASSIGNED');
  });

  it('tells the requester about a staff reply but never about an internal note', async () => {
    const t = await submit();
    await lead.post(`/tickets/${t.referenceNumber}/actions/assign`, {
      expectedVersion: 1,
      teamId: catalog.system.defaultTeamId,
      assigneeId: agentId,
      priority: 'LOW',
    });
    await agent.post(`/tickets/${t.referenceNumber}/messages`, {
      kind: 'INTERNAL_NOTE',
      body: 'Payroll cut-off bug.',
      attachmentIds: [],
    });
    expect((await notes(requesterId, t.id)).map((n) => n.type)).toEqual([
      'TICKET_RECEIVED',
      'TICKET_STATUS_CHANGED',
    ]);
    await agent.post(`/tickets/${t.referenceNumber}/messages`, {
      kind: 'PUBLIC_REPLY',
      body: 'We found it.',
      attachmentIds: [],
    });
    expect((await notes(requesterId, t.id)).at(-1)!.type).toBe('TICKET_PUBLIC_REPLY');
    // The actor is never notified of their own reply.
    expect((await notes(agentId, t.id)).map((n) => n.type)).not.toContain('TICKET_PUBLIC_REPLY');
  });
});

describe('/notifications (FR-044)', () => {
  // @route GET notifications allowed scope
  // @route GET notifications/unread-count allowed
  // @route POST notifications/read-all allowed
  // @route POST notifications/:id/read allowed
  it('lists only my own, counts unread, and marks one or all read', async () => {
    const t = await submit();
    const mine = await requester.get('/notifications');
    expect(mine.status).toBe(200);
    expect(mine.body.items.every((n: { reference: string | null }) => n.reference)).toBe(true);
    const before = (await requester.get('/notifications/unread-count')).body.count as number;
    expect(before).toBeGreaterThan(0);

    const theirs = (await notes(agentId, t.id))[0]!;
    expect((await requester.post(`/notifications/${theirs.id}/read`)).status).toBe(404);
    expect((await requester.post('/notifications/not-a-uuid/read')).status).toBe(404);

    const one = mine.body.items[0].id as string;
    expect((await requester.post(`/notifications/${one}/read`)).status).toBe(204);
    expect((await requester.get('/notifications/unread-count')).body.count).toBe(before - 1);
    expect((await requester.post('/notifications/read-all')).status).toBe(204);
    expect((await requester.get('/notifications/unread-count')).body.count).toBe(0);
    expect((await requester.get('/notifications?unread=true')).body.items).toEqual([]);
    // The agent's are untouched.
    expect((await agent.get('/notifications/unread-count')).body.count).toBeGreaterThan(0);
  });
});

describe('outbox delivery (FR-043, US5 scenarios 2–3, R-12)', () => {
  it('survives SMTP being down, backs off, and sends exactly once after recovery', async () => {
    const t = await submit();
    const transport = h.app.get(MailTransport);
    const worker = h.app.get(OutboxWorker);
    const sent: string[] = [];
    const subject = `[iSUPPORT] ${t.referenceNumber}: Ticket received`;
    const send = vi
      .spyOn(transport, 'send')
      .mockRejectedValue(
        Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }),
      );
    const receipt = () =>
      h.prisma.emailOutbox.findFirstOrThrow({
        where: { ticketId: t.id, toUserId: requesterId, type: 'TICKET_RECEIVED' },
      });

    const now = new Date();
    await worker.run(now);
    expect(await receipt()).toMatchObject({
      status: 'FAILED',
      attempts: 1,
      lastError: 'Error: ECONNREFUSED',
    });
    expect((await receipt()).nextAttemptAt).toEqual(new Date(now.getTime() + MIN));

    // Not due yet: nothing is tried.
    send.mockClear();
    await worker.run(new Date(now.getTime() + 30_000));
    expect(send.mock.calls.filter(([m]) => m.subject === subject)).toHaveLength(0);

    send.mockImplementation(async (m) => {
      sent.push(m.subject);
    });
    await worker.run(new Date(now.getTime() + MIN));
    await worker.run(new Date(now.getTime() + 10 * MIN));
    expect(await receipt()).toMatchObject({ status: 'SENT' });
    const mail = send.mock.calls.find(([m]) => m.subject === subject)![0];
    expect(mail.to).toBe(requesterEmail);
    expect(mail.text).not.toContain('Payslip');
    expect(sent.filter((x) => x === subject)).toHaveLength(1);
  });

  it('expires mail older than 72 hours, and mail about a ticket that has since closed', async () => {
    const t = await submit();
    const worker = h.app.get(OutboxWorker);
    vi.spyOn(h.app.get(MailTransport), 'send').mockRejectedValue(new Error('down'));
    const rows = await h.prisma.emailOutbox.findMany({ where: { ticketId: t.id } });
    await h.prisma.emailOutbox.update({
      where: { id: rows[0]!.id },
      data: { createdAt: new Date(Date.now() - 73 * 60 * MIN) },
    });
    await h.prisma.ticket.update({
      where: { id: t.id },
      data: { status: 'CLOSED', closedAt: new Date(Date.now() + MIN) },
    });
    await worker.run(new Date());
    const after = await h.prisma.emailOutbox.findMany({ where: { ticketId: t.id } });
    expect(after.every((r) => r.status === 'EXPIRED')).toBe(true);
  });

  it('queues a set-password link when an administrator creates a user', async () => {
    const admin = await signInAs(
      h,
      (await createUser(h.prisma, (await h.prisma.office.findFirstOrThrow()).id, ['ADMINISTRATOR']))
        .email,
    );
    const res = await admin.post('/admin/users', {
      email: 'new.person.test@isupport.local',
      firstName: 'New',
      lastName: 'Person',
      rankOrPosition: 'FO1',
      officeId: (await h.prisma.office.findFirstOrThrow()).id,
      roles: [],
    });
    expect(res.status).toBe(201);
    const row = await h.prisma.emailOutbox.findFirstOrThrow({
      where: { toUserId: res.body.id, type: 'ACCOUNT_PASSWORD_SET_LINK' },
    });
    expect((row.payload as { link: string }).link).toMatch(/\/reset-password\/.+/);
    expect(await h.prisma.notification.count({ where: { userId: res.body.id } })).toBe(0);
  });
});

describe('deactivation with open work (US6 scenario 2)', () => {
  // Last in the file: it deactivates the agent.
  it('flags the open tickets for reassignment and tells the team lead', async () => {
    const t = await submit();
    await lead.post(`/tickets/${t.referenceNumber}/actions/assign`, {
      expectedVersion: 1,
      teamId: catalog.system.defaultTeamId,
      assigneeId: agentId,
      priority: 'LOW',
    });
    const admin = await signInAs(
      h,
      (await createUser(h.prisma, (await h.prisma.office.findFirstOrThrow()).id, ['ADMINISTRATOR']))
        .email,
    );
    expect((await admin.post(`/admin/users/${agentId}/deactivate`)).status).toBe(200);
    expect(
      (await h.prisma.ticket.findUniqueOrThrow({ where: { id: t.id } })).needsReassignment,
    ).toBe(true);
    const leadNotes = await h.prisma.notification.findMany({
      where: { userId: leadId, type: 'ASSIGNMENTS_NEED_REASSIGNMENT' },
    });
    expect(leadNotes).toHaveLength(1);
    const queue = await lead.get('/tickets?preset=queue_team&needsReassignment=true');
    expect(queue.body.items.map((x: { referenceNumber: string }) => x.referenceNumber)).toContain(
      t.referenceNumber,
    );
  });
});
