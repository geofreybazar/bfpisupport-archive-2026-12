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
let requester: Client;
let agent: Client;
let agentId: string;
let agent2Id: string;
let lead: Client;
let triage: Client;
let otherTriage: Client;
let tier2: { id: number; name: string };
let routed: Awaited<ReturnType<typeof createCatalog>>;

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma, undefined, 'NHQ');
  const r1 = await createOffice(h.prisma, nhq, 'Region 1');
  const r2 = await createOffice(h.prisma, nhq, 'Region 2');
  const a = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
  const a2 = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
  const l = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
  agentId = a.id;
  agent2Id = a2.id;
  const team = await createTeam(h.prisma, nhq.id, [a.id, a2.id, l.id]);
  await h.prisma.supportTeam.update({ where: { id: team.id }, data: { leadUserId: l.id } });
  tier2 = await h.prisma.supportTeam.update({
    where: { id: (await createTeam(h.prisma, nhq.id, [l.id])).id },
    data: { tier: 2, leadUserId: l.id },
  });
  routed = await createCatalog(h.prisma, nhq.id, team.id);
  requester = await signInAs(h, (await createUser(h.prisma, r1.id)).email);
  agent = await signInAs(h, a.email);
  lead = await signInAs(h, l.email);
  triage = await signInAs(h, (await createUser(h.prisma, nhq.id, ['TRIAGE_OFFICER'])).email);
  otherTriage = await signInAs(h, (await createUser(h.prisma, r2.id, ['TRIAGE_OFFICER'])).email);
  await h.prisma.setting.create({
    data: { key: 'ticket.submissionRateLimitPerHour', value: 1000 },
  });
  h.app.get(SettingsService).invalidate();
});
afterAll(() => h.app.close());

const row = (ref: string) => h.prisma.ticket.findUniqueOrThrow({ where: { referenceNumber: ref } });
const act = (c: Client, ref: string, action: string, body: object) =>
  c.post(`/tickets/${ref}/actions/${action}`, body);

/** A ticket routed to the team and assigned to the agent (version 2, ASSIGNED). */
async function assigned(): Promise<string> {
  const ref = (
    await requester.post('/tickets', {
      categoryId: routed.category.id,
      systemId: routed.system.id,
      subject: 'Scene photos will not upload',
      description: 'Uploading photos to a FIIS case fails with a red error banner.',
      attachmentIds: [],
    })
  ).body.referenceNumber as string;
  const res = await act(lead, ref, 'assign', {
    expectedVersion: 1,
    teamId: routed.system.defaultTeamId,
    assigneeId: agentId,
    priority: 'MEDIUM',
  });
  expect(res.status).toBe(200);
  return ref;
}

describe('the work loop (FR-031, FR-033, US3 scenarios 1–4)', () => {
  it('starts, waits for the requester, resumes on their reply, and resolves with a summary', async () => {
    const ref = await assigned();
    const started = await act(agent, ref, 'start', { expectedVersion: 2 });
    expect(started.status).toBe(200);
    expect(started.body.status).toBe('IN_PROGRESS');
    const firstResponse = (await row(ref)).firstResponseAt;
    expect(firstResponse).not.toBeNull();

    const waiting = await act(agent, ref, 'await-requester', {
      expectedVersion: 3,
      message: 'Which browser are you using?',
    });
    expect(waiting.body.status).toBe('PENDING_USER_RESPONSE');
    expect((await row(ref)).pendingSince).not.toBeNull();
    const asked = await requester.get(`/tickets/${ref}/timeline`);
    expect(JSON.stringify(asked.body)).toContain('Which browser are you using?');

    // A requester reply resumes the ticket automatically.
    const reply = await requester.post(`/tickets/${ref}/messages`, {
      kind: 'PUBLIC_REPLY',
      body: 'Chrome on Windows.',
      attachmentIds: [],
    });
    expect(reply.status).toBe(201);
    const resumed = await row(ref);
    expect(resumed).toMatchObject({ status: 'IN_PROGRESS', pendingSince: null });
    expect(resumed.firstResponseAt).toEqual(firstResponse);

    const noSummary = await act(agent, ref, 'resolve', { expectedVersion: resumed.version });
    expect(noSummary.status).toBe(400);
    const resolved = await act(agent, ref, 'resolve', {
      expectedVersion: resumed.version,
      resolutionSummary: 'Raised the upload limit to 20 MB; please try again.',
    });
    expect(resolved.body.status).toBe('RESOLVED');
    expect((await row(ref)).resolvedAt).not.toBeNull();
    expect((await requester.get(`/tickets/${ref}`)).body.resolutionSummary).toMatch(/upload limit/);
  });

  it('lets the assignee resume by hand, and refuses an agent who is not the assignee', async () => {
    const ref = await assigned();
    await act(agent, ref, 'start', { expectedVersion: 2 });
    await act(agent, ref, 'await-requester', { expectedVersion: 3, message: 'Any screenshot?' });
    const other = await signInAs(
      h,
      (await h.prisma.user.findUniqueOrThrow({ where: { id: agent2Id } })).email,
    );
    expect((await act(other, ref, 'resume', { expectedVersion: 4 })).status).toBe(403);
    const res = await act(agent, ref, 'resume', { expectedVersion: 4 });
    expect(res.body.status).toBe('IN_PROGRESS');
    expect((await act(agent, ref, 'start', { expectedVersion: 5 })).body.error.code).toBe(
      'INVALID_TRANSITION',
    );
  });
});

describe('messages (FR-009, FR-033, FR-041)', () => {
  it('keeps internal notes and their files from the requester everywhere', async () => {
    const ref = await assigned();
    const file = (await agent.upload(PNG, 'server-log.png')).body.id;
    const note = await agent.post(`/tickets/${ref}/messages`, {
      kind: 'INTERNAL_NOTE',
      body: 'Storage quota hit on the FIIS server.',
      attachmentIds: [file],
    });
    expect(note.status).toBe(201);
    expect((await row(ref)).firstResponseAt).toBeNull();

    const detail = await requester.get(`/tickets/${ref}`);
    const timeline = await requester.get(`/tickets/${ref}/timeline`);
    expect(JSON.stringify([detail.body, timeline.body])).not.toMatch(/Storage quota|server-log/);
    expect((await requester.get(`/attachments/${file}/download`)).status).toBe(404);
    expect((await agent.get(`/attachments/${file}/download`)).status).toBe(200);
    const staffView = await lead.get(`/tickets/${ref}/timeline`);
    expect(JSON.stringify(staffView.body)).toContain('Storage quota');
  });

  it('refuses an internal note from the requester', async () => {
    const ref = await assigned();
    const res = await requester.post(`/tickets/${ref}/messages`, {
      kind: 'INTERNAL_NOTE',
      body: 'Let me see the notes.',
      attachmentIds: [],
    });
    expect(res.status).toBe(403);
  });

  it('sets firstResponseAt on the first public staff reply only', async () => {
    const ref = await assigned();
    const msg = (body: string) =>
      agent.post(`/tickets/${ref}/messages`, { kind: 'PUBLIC_REPLY', body, attachmentIds: [] });
    expect((await msg('We are looking into it.')).status).toBe(201);
    const first = (await row(ref)).firstResponseAt;
    expect(first).not.toBeNull();
    await msg('Still on it.');
    expect((await row(ref)).firstResponseAt).toEqual(first);
    // The requester sees the team, not the agent (FR-069a).
    const seen = await requester.get(`/tickets/${ref}/timeline`);
    const reply = seen.body.items.find(
      (i: { body?: string }) => i.body === 'We are looking into it.',
    );
    expect(reply.author).toMatch(/^Support team/);
  });

  it('returns 404 to staff outside the ticket and blocks replies on closed tickets', async () => {
    const ref = await assigned();
    const msg = { kind: 'PUBLIC_REPLY', body: 'Hello', attachmentIds: [] };
    expect((await otherTriage.post(`/tickets/${ref}/messages`, msg)).status).toBe(404);
    await h.prisma.ticket.update({ where: { referenceNumber: ref }, data: { status: 'CLOSED' } });
    expect((await agent.post(`/tickets/${ref}/messages`, msg)).body.error.code).toBe(
      'INVALID_TRANSITION',
    );
  });
});

describe('reassign and escalate (FR-022)', () => {
  it('lets the lead reassign within the team with a reason; the requester sees no names', async () => {
    const ref = await assigned();
    expect(
      (await act(lead, ref, 'reassign', { expectedVersion: 2, assigneeId: agent2Id })).status,
    ).toBe(400);
    const res = await act(lead, ref, 'reassign', {
      expectedVersion: 2,
      assigneeId: agent2Id,
      reason: 'Out on leave until Monday.',
    });
    expect(res.status).toBe(200);
    expect(res.body.assignee.id).toBe(agent2Id);
    expect(
      (await act(agent, ref, 'reassign', { expectedVersion: 3, assigneeId: agentId, reason: 'x' }))
        .status,
    ).toBe(403);
    const seen = await requester.get(`/tickets/${ref}/timeline`);
    expect(JSON.stringify(seen.body)).not.toMatch(/leave|Test User/);
  });

  it('needs a target, accepts only a higher priority or tier, and can hand to the lead', async () => {
    const ref = await assigned();
    expect(
      (await act(agent, ref, 'escalate', { expectedVersion: 2, reason: 'Urgent' })).status,
    ).toBe(400);
    const lower = await act(agent, ref, 'escalate', {
      expectedVersion: 2,
      reason: 'Urgent',
      priority: 'LOW',
    });
    expect(lower.body.error.fields[0].path).toBe('priority');
    const res = await act(agent, ref, 'escalate', {
      expectedVersion: 2,
      reason: 'Affects every station in NCR',
      priority: 'CRITICAL',
      teamId: tier2.id,
      toLead: true,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ priority: 'CRITICAL', team: { id: tier2.id } });
    const t = await h.prisma.ticket.findUniqueOrThrow({
      where: { referenceNumber: ref },
      include: { events: true, team: true },
    });
    expect(t.assigneeId).toBe(t.team!.leadUserId);
    expect(t.events.some((e) => e.type === 'ESCALATED')).toBe(true);
  });
});

describe('GET /tickets/:ref/assignable for leads (FR-022)', () => {
  it('allows the team lead and triage, denies the requester, and hides out-of-scope tickets', async () => {
    const ref = await assigned();
    expect((await lead.get(`/tickets/${ref}/assignable`)).status).toBe(200);
    expect((await triage.get(`/tickets/${ref}/assignable`)).status).toBe(200);
    expect((await requester.get(`/tickets/${ref}/assignable`)).status).toBe(403);
    expect((await otherTriage.get(`/tickets/${ref}/assignable`)).status).toBe(404);
  });
});
