import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SettingsService } from '../../../src/modules/settings/settings.service.js';
import {
  createCatalog,
  createOffice,
  createTeam,
  createUser,
  PNG,
  signInAs,
  startHarness,
  type Client,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let nhq: Awaited<ReturnType<typeof createOffice>>;
let r1: typeof nhq;
let r2: typeof nhq;
let requester: Client;
let requesterId: string;
let otherRequester: Client;
let agent: Client;
let auditor: Client;
let routed: Awaited<ReturnType<typeof createCatalog>>;
let triageOnly: Awaited<ReturnType<typeof createCatalog>>;
let teamName: string;

beforeAll(async () => {
  h = await startHarness();
  nhq = await createOffice(h.prisma, undefined, 'NHQ');
  r1 = await createOffice(h.prisma, nhq, 'Region 1');
  r2 = await createOffice(h.prisma, nhq, 'Region 2');
  const agentUser = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
  const team = await createTeam(h.prisma, nhq.id, [agentUser.id]);
  teamName = team.name;
  routed = await createCatalog(h.prisma, nhq.id, team.id);
  triageOnly = await createCatalog(h.prisma, nhq.id, null);
  const req = await createUser(h.prisma, r1.id);
  requesterId = req.id;
  requester = await signInAs(h, req.email);
  otherRequester = await signInAs(h, (await createUser(h.prisma, r1.id)).email);
  agent = await signInAs(h, agentUser.email);
  auditor = await signInAs(h, (await createUser(h.prisma, r1.id, ['AUDITOR'])).email);
  // The shared requester files many tickets here; FR-010 has its own test below.
  await setSetting('ticket.submissionRateLimitPerHour', 1000);
});
afterAll(() => h.app.close());

const valid = (overrides: object = {}) => ({
  categoryId: routed.category.id,
  systemId: routed.system.id,
  subject: 'Cannot save the incident report',
  description: 'Every time I press Save on the FIIS incident form the page freezes.',
  attachmentIds: [],
  ...overrides,
});

async function setSetting(key: string, value: unknown) {
  await h.prisma.setting.upsert({
    where: { key },
    create: { key, value: value as never },
    update: { value: value as never },
  });
  h.app.get(SettingsService).invalidate();
}

describe('POST /tickets (FR-001–FR-006, FR-023)', () => {
  it('creates a ticket routed to the system default team, with events and an audit entry', async () => {
    const res = await requester.post('/tickets', valid({ requesterUrgency: 'HIGH' }));
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      referenceNumber: expect.stringMatching(/^ISP-\d{4}-\d{6}$/),
      status: 'SUBMITTED',
      routedTo: { teamName },
    });
    const t = await h.prisma.ticket.findUniqueOrThrow({
      where: { referenceNumber: res.body.referenceNumber },
      include: { events: { orderBy: { createdAt: 'asc' } } },
    });
    expect(t).toMatchObject({
      requesterId,
      officeId: r1.id,
      categoryNameSnapshot: routed.category.name,
      systemNameSnapshot: routed.system.name,
      needsTriage: false,
      priority: null,
      requesterUrgency: 'HIGH',
      version: 1,
    });
    expect(t.events.map((e) => e.type)).toEqual(['SUBMITTED', 'ROUTED']);
    expect(
      await h.prisma.auditEntry.count({ where: { action: 'TICKET_CREATED', targetId: t.id } }),
    ).toBe(1);
  });

  it('sends a ticket to triage when the system has no default team or is "I\'m not sure"', async () => {
    const noTeam = await requester.post(
      '/tickets',
      valid({ categoryId: triageOnly.category.id, systemId: triageOnly.system.id }),
    );
    expect(noTeam.body.routedTo).toBe('triage');
    const unsure = await requester.post('/tickets', valid({ systemId: null }));
    expect(unsure.body.routedTo).toBe('triage');
    const t = await h.prisma.ticket.findUniqueOrThrow({
      where: { referenceNumber: unsure.body.referenceNumber },
    });
    expect(t).toMatchObject({ needsTriage: true, teamId: null, systemId: null });
  });

  it('numbers tickets sequentially within the year', async () => {
    const a = (await requester.post('/tickets', valid())).body.referenceNumber as string;
    const b = (await requester.post('/tickets', valid())).body.referenceNumber as string;
    expect(Number(b.slice(-6)) - Number(a.slice(-6))).toBe(1);
  });

  it('reports every invalid field', async () => {
    const res = await requester.post('/tickets', {
      categoryId: routed.category.id,
      systemId: routed.system.id,
      subject: 'Hi',
      description: 'short',
      attachmentIds: [],
    });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.map((f: { path: string }) => f.path).sort()).toEqual([
      'description',
      'subject',
    ]);
  });

  it('ignores a requesterId in the body and rejects unknown keys', async () => {
    const res = await requester.post('/tickets', valid({ requesterId: 'someone-else' }));
    expect(res.status).toBe(400);
  });

  it('rejects an inactive system or category', async () => {
    const old = await createCatalog(h.prisma, nhq.id, null);
    await h.prisma.informationSystem.update({
      where: { id: old.system.id },
      data: { isActive: false },
    });
    await h.prisma.category.update({ where: { id: old.category.id }, data: { isActive: false } });
    const sys = await requester.post('/tickets', valid({ systemId: old.system.id }));
    expect(sys.status).toBe(400);
    expect(sys.body.error.fields[0].path).toBe('systemId');
    const cat = await requester.post('/tickets', valid({ categoryId: old.category.id }));
    expect(cat.body.error.fields[0].path).toBe('categoryId');
  });

  it("enforces attachments per message and per ticket, and only the uploader's clean staged files", async () => {
    await setSetting('attachment.maxPerMessage', 2);
    const ids = [];
    for (let i = 0; i < 3; i += 1) ids.push((await requester.upload(PNG, `s${i}.png`)).body.id);
    const tooMany = await requester.post('/tickets', valid({ attachmentIds: ids }));
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.fields[0].path).toBe('attachmentIds');

    const notMine = (await otherRequester.upload(PNG, 'x.png')).body.id;
    const stolen = await requester.post('/tickets', valid({ attachmentIds: [notMine] }));
    expect(stolen.status).toBe(400);

    const ok = await requester.post('/tickets', valid({ attachmentIds: ids.slice(0, 2) }));
    expect(ok.status).toBe(201);
    // A staged file can be used once.
    const reused = await requester.post('/tickets', valid({ attachmentIds: ids.slice(0, 1) }));
    expect(reused.status).toBe(400);
    await setSetting('attachment.maxPerMessage', 5);
  });

  it('limits submissions per person per hour with 429 (FR-010)', async () => {
    const user = await createUser(h.prisma, r1.id);
    const client = await signInAs(h, user.email);
    await setSetting('ticket.submissionRateLimitPerHour', 2);
    expect((await client.post('/tickets', valid())).status).toBe(201);
    expect((await client.post('/tickets', valid())).status).toBe(201);
    const third = await client.post('/tickets', valid());
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');
    expect(Number(third.headers['retry-after'])).toBeGreaterThan(0);
    await setSetting('ticket.submissionRateLimitPerHour', 1000);
  });

  it('returns the same ticket for a retried Idempotency-Key', async () => {
    const key = { 'Idempotency-Key': 'retry-7f3a-0001' };
    const first = await requester.post('/tickets', valid(), key);
    const again = await requester.post('/tickets', valid(), key);
    expect(first.status).toBe(201);
    expect(again.status).toBe(201);
    expect(again.body.referenceNumber).toBe(first.body.referenceNumber);
    // The key is per user: someone else's identical key is a different submission.
    const other = await otherRequester.post('/tickets', valid(), key);
    expect(other.body.referenceNumber).not.toBe(first.body.referenceNumber);
  });
});

describe('GET /tickets/mine (FR-007)', () => {
  // @route GET tickets/mine allowed scope
  it('lists only my tickets, newest first, filtered by status and searched by reference or subject', async () => {
    const mine = await requester.post('/tickets', valid({ subject: 'Printer queue is stuck' }));
    await otherRequester.post('/tickets', valid({ subject: 'Printer queue is stuck too' }));

    const all = await requester.get('/tickets/mine');
    expect(all.status).toBe(200);
    expect(all.body.total).toBeGreaterThan(0);
    expect(all.body.items[0].referenceNumber).toBe(mine.body.referenceNumber);
    const refs = await h.prisma.ticket.findMany({
      where: { requesterId },
      select: { referenceNumber: true },
    });
    expect(all.body.total).toBe(refs.length);
    expect(all.body.items[0]).not.toHaveProperty('assigneeId');

    const byRef = await requester.get(`/tickets/mine?q=${mine.body.referenceNumber}`);
    expect(byRef.body.items.map((t: { referenceNumber: string }) => t.referenceNumber)).toEqual([
      mine.body.referenceNumber,
    ]);
    const bySubject = await requester.get('/tickets/mine?q=printer');
    expect(bySubject.body.total).toBe(1);
    expect((await requester.get('/tickets/mine?status=CLOSED')).body.total).toBe(0);
    expect((await requester.get('/tickets/mine?status=NOPE')).status).toBe(400);
  });
});

describe('GET /tickets/:ref (FR-007, FR-069, FR-069a)', () => {
  // @route GET tickets/:ref allowed
  it('gives the requester their projection: team name only, no assignee and no internal fields', async () => {
    const { body } = await requester.post('/tickets', valid());
    await h.prisma.ticket.update({
      where: { referenceNumber: body.referenceNumber },
      data: {
        assigneeId: (
          await h.prisma.user.findFirstOrThrow({
            where: { roles: { some: { role: 'SUPPORT_AGENT' } } },
          })
        ).id,
      },
    });
    const res = await requester.get(`/tickets/${body.referenceNumber}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      referenceNumber: body.referenceNumber,
      status: 'SUBMITTED',
      subject: 'Cannot save the incident report',
      team: { name: teamName },
      category: { name: routed.category.name },
      system: { name: routed.system.name },
    });
    for (const hidden of [
      'assigneeId',
      'assignee',
      'needsTriage',
      'needsReassignment',
      'requesterId',
    ])
      expect(res.body).not.toHaveProperty(hidden);
  });

  it('returns 404 to another requester and to an out-of-scope auditor, never 403', async () => {
    const { body } = await requester.post('/tickets', valid());
    expect((await otherRequester.get(`/tickets/${body.referenceNumber}`)).status).toBe(404);
    const r2Auditor = await signInAs(h, (await createUser(h.prisma, r2.id, ['AUDITOR'])).email);
    expect((await r2Auditor.get(`/tickets/${body.referenceNumber}`)).status).toBe(404);
    expect((await requester.get('/tickets/ISP-1999-000001')).status).toBe(404);
  });

  it('gives a team member the staff projection with the assignee', async () => {
    const { body } = await requester.post('/tickets', valid());
    const res = await agent.get(`/tickets/${body.referenceNumber}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('assignee');
    expect(res.body).toHaveProperty('needsTriage', false);
  });
});

describe('timeline and requester replies (FR-008, FR-009)', () => {
  // @route GET tickets/:ref/timeline allowed
  // @route POST tickets/:ref/messages allowed
  it('shows the requester the visible events and lets them reply with an attachment', async () => {
    const { body } = await requester.post('/tickets', valid());
    const ref = body.referenceNumber as string;
    const file = (await requester.upload(PNG, 'more.png')).body.id;

    const reply = await requester.post(`/tickets/${ref}/messages`, {
      kind: 'PUBLIC_REPLY',
      body: 'Here is another screenshot.',
      attachmentIds: [file],
    });
    expect(reply.status).toBe(201);
    expect(reply.body).toMatchObject({
      type: 'message',
      kind: 'PUBLIC_REPLY',
      body: 'Here is another screenshot.',
      attachments: [{ id: file, name: 'more.png' }],
    });

    const timeline = await requester.get(`/tickets/${ref}/timeline`);
    expect(timeline.status).toBe(200);
    const kinds = timeline.body.items.map(
      (i: { type: string; eventType?: string }) => i.eventType ?? i.type,
    );
    expect(kinds).toEqual(expect.arrayContaining(['SUBMITTED', 'message']));
    expect(JSON.stringify(timeline.body)).not.toMatch(/assignee/i);
  });

  it('refuses an internal note from a requester', async () => {
    const { body } = await requester.post('/tickets', valid());
    const res = await requester.post(`/tickets/${body.referenceNumber}/messages`, {
      kind: 'INTERNAL_NOTE',
      body: 'I should not be able to do this.',
      attachmentIds: [],
    });
    expect(res.status).toBe(403);
  });

  it('refuses a reply from someone who can see the ticket but is not its requester or staff', async () => {
    const { body } = await requester.post('/tickets', valid());
    expect((await auditor.get(`/tickets/${body.referenceNumber}`)).status).toBe(200);
    const res = await auditor.post(`/tickets/${body.referenceNumber}/messages`, {
      kind: 'PUBLIC_REPLY',
      body: 'Auditors are read only.',
      attachmentIds: [],
    });
    expect(res.status).toBe(403);
  });

  it('returns 404 out of scope and 409 on a Closed or Rejected ticket', async () => {
    const { body } = await requester.post('/tickets', valid());
    const ref = body.referenceNumber as string;
    const msg = { kind: 'PUBLIC_REPLY', body: 'Any update?', attachmentIds: [] };
    expect((await otherRequester.post(`/tickets/${ref}/messages`, msg)).status).toBe(404);
    expect((await otherRequester.get(`/tickets/${ref}/timeline`)).status).toBe(404);
    for (const status of ['CLOSED', 'REJECTED'] as const) {
      await h.prisma.ticket.update({ where: { referenceNumber: ref }, data: { status } });
      const res = await requester.post(`/tickets/${ref}/messages`, msg);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('INVALID_TRANSITION');
    }
  });
});
