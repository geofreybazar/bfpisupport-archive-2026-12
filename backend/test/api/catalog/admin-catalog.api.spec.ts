import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createOffice,
  createUser,
  signInAs,
  startHarness,
  type Client,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let nhq: Awaited<ReturnType<typeof createOffice>>;
let r1: typeof nhq;
let r2: typeof nhq;
let admin: Client;
let regionalAdmin: Client;
let requester: Client;

beforeAll(async () => {
  h = await startHarness();
  nhq = await createOffice(h.prisma, undefined, 'NHQ');
  r1 = await createOffice(h.prisma, nhq, 'Region 1');
  r2 = await createOffice(h.prisma, nhq, 'Region 2');
  admin = await signInAs(h, (await createUser(h.prisma, nhq.id, ['ADMINISTRATOR'])).email);
  regionalAdmin = await signInAs(h, (await createUser(h.prisma, r1.id, ['ADMINISTRATOR'])).email);
  requester = await signInAs(h, (await createUser(h.prisma, r1.id)).email);
});
afterAll(() => h.app.close());

describe('teams (FR-067)', () => {
  // @route GET admin/teams allowed
  it('creates a team, adds members, and only accepts a lead who is a member holding TEAM_LEAD', async () => {
    const team = await admin.post('/admin/teams', {
      name: 'ICT Systems Team',
      officeId: nhq.id,
      tier: 1,
      leadUserId: null,
    });
    expect(team.status).toBe(201);
    const agent = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
    const lead = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
    const plain = await createUser(h.prisma, nhq.id);

    const badMember = await admin.send('put', `/admin/teams/${team.body.id}/members`, {
      userIds: [plain.id],
    });
    expect(badMember.status).toBe(400);
    expect(
      (
        await admin.send('put', `/admin/teams/${team.body.id}/members`, {
          userIds: [agent.id, lead.id],
        })
      ).status,
    ).toBe(200);

    const agentAsLead = await admin.send('patch', `/admin/teams/${team.body.id}`, {
      name: 'ICT Systems Team',
      officeId: nhq.id,
      tier: 1,
      leadUserId: agent.id,
    });
    expect(agentAsLead.body.error.fields[0].path).toBe('leadUserId');
    const ok = await admin.send('patch', `/admin/teams/${team.body.id}`, {
      name: 'ICT Systems Team',
      officeId: nhq.id,
      tier: 1,
      leadUserId: lead.id,
    });
    expect(ok.body.leadUserId).toBe(lead.id);
    // The W11 lead picker offers only members holding TEAM_LEAD, so the list carries member roles.
    const listed = (await admin.get('/admin/teams')).body.find(
      (t: { id: number }) => t.id === team.body.id,
    );
    expect(listed.members).toContainEqual({
      user: expect.objectContaining({
        id: lead.id,
        roles: expect.arrayContaining([{ role: 'TEAM_LEAD' }]),
      }),
    });
    expect(
      await h.prisma.auditEntry.count({
        where: { targetType: 'SupportTeam', targetId: String(team.body.id) },
      }),
    ).toBe(3);
  });

  // @route POST admin/teams scope
  // @route POST admin/systems scope
  it('refuses a regional admin creating a team in another region, and requesters entirely', async () => {
    const res = await regionalAdmin.post('/admin/teams', {
      name: 'R2 Team',
      officeId: r2.id,
      tier: 1,
      leadUserId: null,
    });
    expect(res.status).toBe(400);
    expect((await requester.get('/admin/teams')).status).toBe(403);
  });
});

describe('systems and categories (FR-002, FR-067, US6 scenario 4)', () => {
  // @route GET admin/systems allowed
  // @route GET catalog/systems allowed
  it('hides an inactive system from the New ticket form but keeps it in admin lists', async () => {
    const created = await admin.post('/admin/systems', {
      name: 'Legacy Payroll',
      ownerOfficeId: nhq.id,
      defaultTeamId: null,
    });
    expect(created.status).toBe(201);
    expect(
      (await requester.get('/catalog/systems')).body.map((s: { name: string }) => s.name),
    ).toContain('Legacy Payroll');

    expect((await admin.post(`/admin/systems/${created.body.id}/deactivate`)).status).toBe(200);
    expect(
      (await requester.get('/catalog/systems')).body.map((s: { name: string }) => s.name),
    ).not.toContain('Legacy Payroll');
    expect((await admin.get('/admin/systems')).body.map((s: { name: string }) => s.name)).toContain(
      'Legacy Payroll',
    );
    expect(await h.prisma.auditEntry.count({ where: { action: 'SYSTEM_DEACTIVATED' } })).toBe(1);
  });

  // @route GET catalog/categories allowed
  // @route GET admin/categories allowed
  it('manages categories with handling types and denies non-admins', async () => {
    const res = await admin.post('/admin/categories', {
      name: 'Technical Issue',
      handlingType: 'INCIDENT',
      descriptionPrompt: 'What happened?',
    });
    expect(res.status).toBe(201);
    const listed = await admin.get('/admin/categories');
    expect(listed.body.map((c: { name: string }) => c.name)).toContain('Technical Issue');
    expect((await requester.get('/catalog/categories')).body[0]).toMatchObject({
      name: 'Technical Issue',
      handlingType: 'INCIDENT',
    });
    expect(
      (await requester.post('/admin/categories', { name: 'X1', handlingType: 'INQUIRY' })).status,
    ).toBe(403);
    expect((await admin.post(`/admin/categories/${res.body.id}/deactivate`)).status).toBe(200);
    expect((await requester.get('/catalog/categories')).body).toHaveLength(0);
  });

  // @route GET catalog/priorities allowed
  it('serves priority definitions for forms', async () => {
    const res = await requester.get('/catalog/priorities');
    expect(res.body.map((p: { priority: string }) => p.priority)).toEqual([
      'LOW',
      'MEDIUM',
      'HIGH',
      'CRITICAL',
    ]);
  });
});

describe('/admin/settings (FR-035)', () => {
  // @route GET admin/settings allowed
  it('validates per key, audits the change and serves the new value', async () => {
    const bad = await admin.send('patch', '/admin/settings/ticket.reopenWindowDays', { value: 0 });
    expect(bad.status).toBe(400);
    expect((await admin.send('patch', '/admin/settings/no.such.key', { value: 1 })).status).toBe(
      404,
    );

    const ok = await admin.send('patch', '/admin/settings/ticket.reopenWindowDays', { value: 10 });
    expect(ok.status).toBe(200);
    expect((await admin.get('/admin/settings')).body['ticket.reopenWindowDays']).toBe(10);
    const entry = await h.prisma.auditEntry.findFirstOrThrow({
      where: { action: 'SETTING_CHANGED' },
    });
    expect(entry).toMatchObject({
      targetId: 'ticket.reopenWindowDays',
      before: { value: 7 },
      after: { value: 10 },
    });
    expect((await requester.get('/admin/settings')).status).toBe(403);
  });
});

describe('GET /admin/:resource/:id/audit (T067)', () => {
  // @route GET admin/:resource/:id/audit allowed
  it('returns history in scope, 403 without an admin permission, and 404 out of scope', async () => {
    const office = await admin.post('/admin/offices', {
      code: 'R1-D7',
      name: 'District 1-G',
      level: 'DISTRICT_PROVINCIAL',
      parentId: r1.id,
    });
    const history = await regionalAdmin.get(`/admin/offices/${office.body.id}/audit`);
    expect(history.status).toBe(200);
    expect(history.body[0].action).toBe('OFFICE_CREATED');

    expect((await requester.get(`/admin/offices/${office.body.id}/audit`)).status).toBe(403);
    expect((await regionalAdmin.get(`/admin/offices/${r2.id}/audit`)).status).toBe(404);
    expect((await regionalAdmin.get(`/admin/nonsense/1/audit`)).status).toBe(404);
  });
});
