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

// US8 (FR-050, FR-052): every dashboard figure is `{count, listQuery}`, and the count must equal the
// total of the list it links to: GET /tickets (staff) or GET /tickets/mine (requester).

type Figure = { count: number; listQuery: Record<string, string> };

let h: Harness;
let requester: Client;
let requesterOnly: Client;
let agent: Client;
let lead: Client;
let triage: Client;
let otherRegionTriage: Client;
let management: Client;
let otherRegionManagement: Client;
let admin: Client;
let auditor: Client;
let agentId: string;
const refs: Record<string, string> = {};

const DAY = 86_400_000;

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma, undefined, 'NHQ');
  const r1 = await createOffice(h.prisma, nhq, 'Region 1');
  const r1station = await createOffice(h.prisma, r1, 'Station 1');
  const r2 = await createOffice(h.prisma, nhq, 'Region 2');
  const agentUser = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
  agentId = agentUser.id;
  const leadUser = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
  const team = await createTeam(h.prisma, nhq.id, [agentUser.id, leadUser.id]);
  await h.prisma.supportTeam.update({ where: { id: team.id }, data: { leadUserId: leadUser.id } });
  const routed = await createCatalog(h.prisma, nhq.id, team.id);
  const unrouted = await createCatalog(h.prisma, nhq.id, null);
  await h.prisma.setting.create({
    data: { key: 'ticket.submissionRateLimitPerHour', value: 1000 },
  });
  h.app.get(SettingsService).invalidate();

  const requesterUser = await createUser(h.prisma, r1station.id);
  requester = await signInAs(h, requesterUser.email);
  requesterOnly = await signInAs(h, (await createUser(h.prisma, r2.id)).email);
  agent = await signInAs(h, agentUser.email);
  lead = await signInAs(h, leadUser.email);
  triage = await signInAs(h, (await createUser(h.prisma, r1.id, ['TRIAGE_OFFICER'])).email);
  otherRegionTriage = await signInAs(
    h,
    (await createUser(h.prisma, r2.id, ['TRIAGE_OFFICER'])).email,
  );
  management = await signInAs(h, (await createUser(h.prisma, r1.id, ['MANAGEMENT'])).email);
  otherRegionManagement = await signInAs(
    h,
    (await createUser(h.prisma, r2.id, ['MANAGEMENT'])).email,
  );
  admin = await signInAs(h, (await createUser(h.prisma, nhq.id, ['ADMINISTRATOR'])).email);
  auditor = await signInAs(h, (await createUser(h.prisma, nhq.id, ['AUDITOR'])).email);

  /** Files a ticket as the requester (from Region 1's station), then sets its state directly. */
  async function file(key: string, toTriage: boolean, data: Record<string, unknown> = {}) {
    const c = toTriage ? unrouted : routed;
    const res = await requester.post('/tickets', {
      categoryId: c.category.id,
      systemId: c.system.id,
      subject: `Dashboard fixture ${key}`,
      description: 'A fixture ticket for the dashboard counts.',
      attachmentIds: [],
    });
    expect(res.status).toBe(201);
    refs[key] = res.body.referenceNumber;
    if (Object.keys(data).length)
      await h.prisma.ticket.update({ where: { referenceNumber: refs[key] }, data });
  }
  const now = Date.now();
  await file('triage1', true);
  await file('triage2', true);
  await file('unassigned', false, { submittedAt: new Date(now - 5 * DAY) });
  await file('mineHigh', false, {
    assigneeId: agentId,
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    firstResponseAt: new Date(now + 60_000),
  });
  await file('mineWaiting', false, {
    assigneeId: agentId,
    status: 'PENDING_USER_RESPONSE',
    priority: 'MEDIUM',
    submittedAt: new Date(now - 10 * DAY),
  });
  await file('mineResolved', false, {
    assigneeId: agentId,
    status: 'RESOLVED',
    priority: 'LOW',
    resolvedAt: new Date(),
  });
  await file('closed', false, {
    assigneeId: agentId,
    status: 'CLOSED',
    priority: 'CRITICAL',
    closedAt: new Date(),
  });
});
afterAll(() => h.app.close());

/** Every `{count, listQuery}` anywhere in a dashboard response. */
function figures(body: unknown, out: Figure[] = []): Figure[] {
  if (Array.isArray(body)) body.forEach((b) => figures(b, out));
  else if (body && typeof body === 'object') {
    const o = body as Record<string, unknown>;
    if (typeof o['count'] === 'number' && o['listQuery'] && typeof o['listQuery'] === 'object')
      out.push(o as Figure);
    Object.values(o).forEach((v) => figures(v, out));
  }
  return out;
}

/** Asserts that each figure's count is the total of the list it links to, as the same user. */
async function expectCountsMatchLists(client: Client, body: unknown, list = '/tickets') {
  const all = figures(body);
  expect(all.length).toBeGreaterThan(0);
  for (const f of all) {
    const res = await client.get(list).query(f.listQuery);
    expect(res.status, JSON.stringify(f.listQuery)).toBe(200);
    expect({ listQuery: f.listQuery, total: res.body.total }).toEqual({
      listQuery: f.listQuery,
      total: f.count,
    });
  }
}

describe('GET /dashboards/requester (US8 scenario 1)', () => {
  // @route GET dashboards/requester allowed
  it('lists the ticket waiting for their reply first, and every count matches My tickets', async () => {
    const res = await requester.get('/dashboards/requester');
    expect(res.status).toBe(200);
    expect(res.body.waiting.count).toBe(1);
    expect(res.body.waiting.items[0].referenceNumber).toBe(refs['mineWaiting']);
    expect(res.body.open.count).toBe(5);
    expect(res.body.resolved.count).toBe(1);
    expect(res.body.resolved.items[0].referenceNumber).toBe(refs['mineResolved']);
    expect(res.body.closedThisYear.count).toBe(1);
    await expectCountsMatchLists(requester, res.body, '/tickets/mine');
  });

  it('shows only the signed-in person their own tickets', async () => {
    const res = await requesterOnly.get('/dashboards/requester');
    expect(res.status).toBe(200);
    expect(figures(res.body).every((f) => f.count === 0)).toBe(true);
  });
});

describe('GET /dashboards/agent', () => {
  // @route GET dashboards/agent allowed scope
  it('counts my work, and every count matches the list it links to', async () => {
    const res = await agent.get('/dashboards/agent');
    expect(res.status).toBe(200);
    expect(res.body.assignedToMe.count).toBe(3);
    expect(res.body.inProgress.count).toBe(1);
    expect(res.body.waitingOnRequester.count).toBe(1);
    expect(res.body.resolved.count).toBe(1);
    // Highest priority first.
    expect(res.body.queue[0].referenceNumber).toBe(refs['mineHigh']);
    await expectCountsMatchLists(agent, res.body);
  });

  it('denies a requester, a team lead and management (403)', async () => {
    for (const c of [requesterOnly, lead, management])
      expect((await c.get('/dashboards/agent')).status).toBe(403);
  });
});

describe('GET /dashboards/team-lead', () => {
  // @route GET dashboards/team-lead allowed
  it('shows team workload, unassigned tickets and age bands, all matching their lists', async () => {
    const res = await lead.get('/dashboards/team-lead');
    expect(res.status).toBe(200);
    expect(res.body.teamOpen.count).toBe(4);
    expect(res.body.unassigned.count).toBe(1);
    expect(res.body.unassignedTickets[0].referenceNumber).toBe(refs['unassigned']);
    expect(res.body.criticalAndHigh.count).toBe(1);
    const member = res.body.workload.find(
      (w: { assignee: { id: string } | null }) => w.assignee?.id === agentId,
    );
    expect(member.total.count).toBe(3);
    expect(member.byPriority.HIGH.count).toBe(1);
    const nobody = res.body.workload.find((w: { assignee: unknown }) => w.assignee === null);
    expect(nobody.total.count).toBe(1);
    const bands = Object.fromEntries(
      res.body.ageBands.map((b: { band: string; figure: Figure }) => [b.band, b.figure.count]),
    );
    expect(bands).toEqual({ today: 2, '1-3': 0, '4-7': 1, over7: 1 });
    await expectCountsMatchLists(lead, res.body);
  });

  it('filters the team queue by assignee, including "none"', async () => {
    const none = await lead.get('/tickets').query({ preset: 'queue_team', assignee: 'none' });
    expect(none.body.total).toBe(1);
    const bad = await lead.get('/tickets').query({ assignee: 'someone' });
    expect(bad.status).toBe(400);
  });

  // @route GET dashboards/team-lead scope
  it('shows the lead of another team none of this team’s tickets', async () => {
    const nhq = await h.prisma.office.findFirstOrThrow({ where: { name: 'NHQ' } });
    const otherLead = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
    await createTeam(h.prisma, nhq.id, [otherLead.id]);
    const res = await (await signInAs(h, otherLead.email)).get('/dashboards/team-lead');
    expect(res.status).toBe(200);
    expect(res.body.teamOpen.count).toBe(0);
    expect(res.body.unassigned.count).toBe(0);
  });

  it('denies an agent and a triage officer (403)', async () => {
    for (const c of [agent, triage])
      expect((await c.get('/dashboards/team-lead')).status).toBe(403);
  });
});

describe('GET /dashboards/triage', () => {
  // @route GET dashboards/triage allowed
  it('shows the intake queue size and age, and every count matches its list', async () => {
    const res = await triage.get('/dashboards/triage');
    expect(res.status).toBe(200);
    expect(res.body.needsTriage.count).toBe(2);
    const oldest = await h.prisma.ticket.findUniqueOrThrow({
      where: { referenceNumber: refs['triage1'] },
    });
    expect(res.body.oldestWaiting.submittedAt).toBe(oldest.submittedAt.toISOString());
    expect(res.body.receivedToday.count).toBe(5);
    expect(res.body.bySystem.length).toBe(2);
    await expectCountsMatchLists(triage, res.body);
  });

  // @route GET dashboards/triage scope
  it('respects office scope (FR-052): another region sees none of Region 1 intake', async () => {
    const res = await otherRegionTriage.get('/dashboards/triage');
    expect(res.status).toBe(200);
    expect(res.body.needsTriage.count).toBe(0);
    expect(res.body.oldestWaiting.submittedAt).toBeNull();
  });

  it('denies an agent (403)', async () => {
    expect((await agent.get('/dashboards/triage')).status).toBe(403);
  });
});

describe('GET /dashboards/management', () => {
  // @route GET dashboards/management allowed
  it('shows headline figures for the period, all matching their lists', async () => {
    const res = await management.get('/dashboards/management').query({ period: 'this_year' });
    expect(res.status).toBe(200);
    // Two fixtures are backdated 5 and 10 days, so in early January they fall in last year.
    expect(res.body.closed.count).toBe(1);
    expect(res.body.submitted.count).toBe(res.body.closed.count + res.body.stillOpen.count);
    expect(res.body.submitted.count).toBeGreaterThanOrEqual(5);
    // Only mineHigh has a first response (1 minute); only mineResolved is resolved (at once).
    expect(res.body.medianFirstResponse.minutes).toBe(1);
    expect(res.body.medianResolution.minutes).toBe(0);
    expect(res.body.topSystems.length).toBe(2);
    expect(res.body.perWeek.length).toBeGreaterThan(50);
    await expectCountsMatchLists(management, res.body);
  });

  // @route GET dashboards/management scope
  it('narrows to an office subtree, and keeps other regions out (FR-052)', async () => {
    const r1 = await h.prisma.office.findFirstOrThrow({ where: { name: 'Region 1' } });
    const scoped = await admin
      .get('/dashboards/management')
      .query({ period: 'this_year', officeId: r1.id });
    const all = await management.get('/dashboards/management').query({ period: 'this_year' });
    expect(scoped.body.submitted.count).toBe(all.body.submitted.count);
    await expectCountsMatchLists(admin, scoped.body);
    const other = await otherRegionManagement.get('/dashboards/management');
    expect(other.body.submitted.count).toBe(0);
  });

  it('rejects an unknown period (400) and denies an agent and an auditor (403)', async () => {
    expect((await management.get('/dashboards/management?period=forever')).status).toBe(400);
    for (const c of [agent, auditor])
      expect((await c.get('/dashboards/management')).status).toBe(403);
  });
});
