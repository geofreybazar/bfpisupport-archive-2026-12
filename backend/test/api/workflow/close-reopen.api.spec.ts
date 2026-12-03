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
let other: Client;
let agent: Client;
let agentId: string;
let lead: Client;
let catalog: Awaited<ReturnType<typeof createCatalog>>;

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma, undefined, 'NHQ');
  const a = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
  const l = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
  agentId = a.id;
  const team = await createTeam(h.prisma, nhq.id, [a.id, l.id]);
  await h.prisma.supportTeam.update({ where: { id: team.id }, data: { leadUserId: l.id } });
  catalog = await createCatalog(h.prisma, nhq.id, team.id);
  requester = await signInAs(h, (await createUser(h.prisma, nhq.id)).email);
  other = await signInAs(h, (await createUser(h.prisma, nhq.id)).email);
  agent = await signInAs(h, a.email);
  lead = await signInAs(h, l.email);
  await h.prisma.setting.create({
    data: { key: 'ticket.submissionRateLimitPerHour', value: 1000 },
  });
  h.app.get(SettingsService).invalidate();
});
afterAll(() => h.app.close());

const row = (ref: string) => h.prisma.ticket.findUniqueOrThrow({ where: { referenceNumber: ref } });
const act = (c: Client, ref: string, action: string, body: object) =>
  c.post(`/tickets/${ref}/actions/${action}`, body);

/** A ticket the agent has resolved (version 5). */
async function resolved(): Promise<string> {
  const ref = (
    await requester.post('/tickets', {
      categoryId: catalog.category.id,
      systemId: catalog.system.id,
      subject: 'Printer will not print',
      description: 'The office printer shows paper jam but there is no paper stuck.',
      attachmentIds: [],
    })
  ).body.referenceNumber as string;
  const steps: [Client, string, object][] = [
    [
      lead,
      'assign',
      { teamId: catalog.system.defaultTeamId, assigneeId: agentId, priority: 'LOW' },
    ],
    [agent, 'start', {}],
    [agent, 'resolve', { resolutionSummary: 'Cleared the sensor and printed a test page.' }],
  ];
  for (const [c, action, body] of steps) {
    const { version } = await row(ref);
    expect((await act(c, ref, action, { expectedVersion: version, ...body })).status).toBe(200);
  }
  return ref;
}

describe('confirm (US4 scenario 1, FR-034)', () => {
  it('closes the ticket for good: replies and actions are refused afterwards', async () => {
    const ref = await resolved();
    const { version } = await row(ref);
    expect((await act(other, ref, 'confirm', { expectedVersion: version })).status).toBe(404);
    expect((await act(agent, ref, 'confirm', { expectedVersion: version })).status).toBe(403);
    const res = await act(requester, ref, 'confirm', { expectedVersion: version });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CLOSED');
    expect(await row(ref)).toMatchObject({ closedBy: 'REQUESTER', status: 'CLOSED' });
    expect((await row(ref)).closedAt).not.toBeNull();

    const reply = await requester.post(`/tickets/${ref}/messages`, {
      kind: 'PUBLIC_REPLY',
      body: 'One more thing',
      attachmentIds: [],
    });
    expect(reply.body.error.code).toBe('INVALID_TRANSITION');
    const again = await act(requester, ref, 'reopen', {
      expectedVersion: version + 1,
      reason: 'x',
    });
    expect(again.body.error.code).toBe('INVALID_TRANSITION');
  });
});

describe('reopen (FR-032, US4 scenario 2)', () => {
  it('returns the ticket to the same assignee with the reason, counting the reopen', async () => {
    const ref = await resolved();
    const { version } = await row(ref);
    expect((await act(requester, ref, 'reopen', { expectedVersion: version })).status).toBe(400);
    const res = await act(requester, ref, 'reopen', {
      expectedVersion: version,
      reason: 'It jammed again after an hour.',
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('IN_PROGRESS');
    const t = await h.prisma.ticket.findUniqueOrThrow({
      where: { referenceNumber: ref },
      include: { events: { where: { type: 'REOPENED' } } },
    });
    expect(t).toMatchObject({ assigneeId: agentId, reopenCount: 1, resolvedAt: null });
    expect(t.events).toHaveLength(1);
    const seen = await requester.get(`/tickets/${ref}/timeline`);
    expect(JSON.stringify(seen.body)).toContain('It jammed again after an hour.');
  });

  it('says when the window closes, and refuses with 410 afterwards (exact 24 h days, R-16)', async () => {
    const ref = await resolved();
    const detail = await requester.get(`/tickets/${ref}`);
    const resolvedAt = (await row(ref)).resolvedAt!;
    expect(new Date(detail.body.reopenUntil).getTime()).toBe(resolvedAt.getTime() + 7 * 86_400_000);

    await h.prisma.ticket.update({
      where: { referenceNumber: ref },
      data: { resolvedAt: new Date(Date.now() - 7 * 86_400_000 - 1000) },
    });
    const { version } = await row(ref);
    const res = await act(requester, ref, 'reopen', { expectedVersion: version, reason: 'Again' });
    expect(res.status).toBe(410);
    expect(res.body.error.code).toBe('REOPEN_WINDOW_EXPIRED');
    expect((await row(ref)).status).toBe('RESOLVED');
  });
});

describe('a related ticket after the window (US4 scenario 4)', () => {
  it("links a new ticket to the requester's closed one, and refuses other tickets", async () => {
    const closed = await resolved();
    await act(requester, closed, 'confirm', { expectedVersion: (await row(closed)).version });
    const body = (relatedToReference: string) => ({
      categoryId: catalog.category.id,
      systemId: catalog.system.id,
      subject: 'Printer jams again',
      description: 'The same paper jam message is back this week.',
      attachmentIds: [],
      relatedToReference,
    });
    const res = await requester.post('/tickets', body(closed));
    expect(res.status).toBe(201);
    const t = await h.prisma.ticket.findUniqueOrThrow({
      where: { referenceNumber: res.body.referenceNumber },
      include: { relatedTo: true },
    });
    expect(t.relatedTo?.referenceNumber).toBe(closed);
    expect((await requester.get(`/tickets/${res.body.referenceNumber}`)).body.relatedTo).toBe(
      closed,
    );

    // Not someone else's ticket, and not one that is still open.
    const bad = await other.post('/tickets', body(closed));
    expect(bad.body.error.fields[0].path).toBe('relatedToReference');
    const open = await resolved();
    const notClosed = await requester.post('/tickets', body(open));
    expect(notClosed.body.error.fields[0].path).toBe('relatedToReference');
  });
});
