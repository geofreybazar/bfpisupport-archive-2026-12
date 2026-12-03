import { AUDIT_ACTIONS } from '@isupport/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccountMailer } from '../../../src/modules/identity/account-mailer.js';
import { base32Decode, totp } from '../../../src/modules/identity/domain/totp.js';
import { JobRunner } from '../../../src/modules/jobs/job-runner.js';
import {
  Client,
  createCatalog,
  createOffice,
  createTeam,
  createUser,
  PNG,
  signInAs,
  startHarness,
  TEST_PASSWORD,
  type Harness,
} from '../support/harness.js';

// FR-060, SC-002: one pass through every audited feature must produce every audit action. A new
// action without a writer, or a writer that stops auditing, fails this test.
let h: Harness;
afterAll(() => h.app.close());

beforeAll(async () => {
  h = await startHarness();
});

const ok = (res: { status: number; body: unknown }, label: string) => {
  expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBeLessThan(300);
  // Response bodies here only feed ids and tokens into the next request.
  return res.body as Record<string, string>;
};

describe('audit coverage (FR-060, SC-002)', () => {
  // @route POST auth/sign-in allowed
  // @route POST auth/change-password allowed
  // @route POST auth/reset-password allowed
  // @route POST auth/mfa/enroll allowed
  // @route POST auth/mfa/activate allowed
  // @route POST admin/users allowed
  // @route PATCH admin/users/:id allowed
  // @route PUT admin/users/:id/roles allowed
  // @route POST admin/users/:id/deactivate allowed
  // @route POST admin/users/:id/reactivate allowed
  // @route POST admin/users/:id/unlock allowed
  // @route POST admin/users/:id/reset-mfa allowed
  // @route POST admin/users/import/preview allowed
  // @route POST admin/users/import/commit allowed
  // @route POST admin/offices allowed
  // @route PATCH admin/offices/:id allowed
  // @route POST admin/offices/:id/move allowed
  // @route POST admin/offices/:id/units allowed
  // @route PATCH admin/units/:id allowed
  // @route POST admin/offices/:id/deactivate allowed
  // @route POST admin/teams allowed
  // @route PATCH admin/teams/:id allowed
  // @route PUT admin/teams/:id/members allowed
  // @route POST admin/teams/:id/deactivate allowed
  // @route POST admin/systems allowed
  // @route PATCH admin/systems/:id allowed
  // @route POST admin/systems/:id/deactivate allowed
  // @route POST admin/categories allowed
  // @route PATCH admin/categories/:id allowed
  // @route POST admin/categories/:id/deactivate allowed
  // @route PATCH admin/settings/:key allowed
  // @route POST tickets allowed
  // @route POST attachments allowed
  // @route POST tickets/:ref/links allowed
  // @route POST tickets/:ref/redactions allowed
  // @route POST tickets/:ref/actions/assign allowed
  // @route POST tickets/:ref/actions/start allowed
  // @route POST tickets/:ref/actions/set-priority allowed
  // @route POST tickets/:ref/actions/reclassify allowed
  // @route POST tickets/:ref/actions/escalate allowed
  // @route POST tickets/:ref/actions/reassign allowed
  // @route POST tickets/:ref/actions/await-requester allowed
  // @route POST tickets/:ref/actions/resume allowed
  // @route POST tickets/:ref/actions/resolve allowed
  // @route POST tickets/:ref/actions/confirm allowed
  // @route POST tickets/:ref/actions/reopen allowed
  // @route POST tickets/:ref/actions/reject allowed
  it('writes an AuditEntry for every audited action', async () => {
    const nhq = await createOffice(h.prisma, undefined, 'NHQ');
    const r1 = await createOffice(h.prisma, nhq, 'Region 1');
    const r2 = await createOffice(h.prisma, nhq, 'Region 2');
    const adminUser = await createUser(h.prisma, nhq.id, ['ADMINISTRATOR']);
    const admin = await signInAs(h, adminUser.email); // AUTH_LOGIN_SUCCESS

    // ── Identity ──
    const victim = await createUser(h.prisma, nhq.id);
    const anon = await new Client(h).init();
    for (let i = 0; i < 5; i += 1)
      await anon.post('/auth/sign-in', { email: victim.email, password: 'wrong password!' }); // FAILED, LOCKED
    ok(await admin.post(`/admin/users/${victim.id}/unlock`), 'unlock'); // AUTH_UNLOCKED
    const self = await signInAs(h, victim.email);
    ok(
      await self.post('/auth/change-password', {
        currentPassword: TEST_PASSWORD,
        newPassword: 'a brand new passphrase',
      }),
      'change password',
    ); // AUTH_PASSWORD_CHANGED
    await anon.post('/auth/forgot-password', { email: victim.email }); // RESET_REQUESTED
    const token = h.app.get(AccountMailer).sentForTests.at(-1)!.link.split('/reset-password/')[1]!;
    ok(
      await anon.post('/auth/reset-password', { token, newPassword: 'another new passphrase' }),
      'reset',
    ); // AUTH_PASSWORD_RESET

    const mfaUser = await createUser(h.prisma, nhq.id, ['ADMINISTRATOR']);
    const mfa = await signInAs(h, mfaUser.email);
    const secret = base32Decode(
      ok(await mfa.post('/auth/mfa/enroll'), 'enroll')['secretForManualEntry'],
    );
    ok(await mfa.post('/auth/mfa/activate', { code: totp(secret, new Date()) }), 'activate'); // ENROLLED
    const challenge = ok(
      await anon.post('/auth/sign-in', { email: mfaUser.email, password: TEST_PASSWORD }),
      'mfa sign-in',
    )['challengeId'];
    await anon.post('/auth/mfa/verify', { challengeId: challenge, code: '000000' }); // AUTH_MFA_FAILED
    ok(await admin.post(`/admin/users/${mfaUser.id}/reset-mfa`), 'reset mfa'); // AUTH_MFA_RESET

    // ── Users ──
    const user = ok(
      await admin.post('/admin/users', {
        email: 'covered.person.test@isupport.local',
        firstName: 'Covered',
        lastName: 'Person',
        rankOrPosition: 'FO1',
        officeId: r1.id,
        roles: [],
      }),
      'create user',
    );
    ok(
      await admin.send('patch', `/admin/users/${user['id']}`, {
        firstName: 'Covered',
        lastName: 'Renamed',
        rankOrPosition: 'FO2',
        officeId: r1.id,
      }),
      'update user',
    );
    ok(
      await admin.send('put', `/admin/users/${user['id']}/roles`, { roles: ['SUPPORT_AGENT'] }),
      'roles',
    );
    ok(await admin.post(`/admin/users/${user['id']}/deactivate`), 'deactivate'); // + SESSIONS_REVOKED
    ok(await admin.post(`/admin/users/${user['id']}/reactivate`), 'reactivate');
    const csv = `lastName,firstName,middleName,rankOrPosition,officeCode,email,contactNumber,roles\nImported,Ivy,,FO1,${r1.code},ivy.imported.test@isupport.local,,\n`;
    const preview = await admin.agent
      .post('/api/v1/admin/users/import/preview')
      .set('Origin', h.origin)
      .set('X-CSRF-Token', admin.csrf)
      .attach('file', Buffer.from(csv), 'people.csv');
    ok(
      await admin.post('/admin/users/import/commit', {
        previewId: ok(preview, 'preview')['previewId'],
      }),
      'import',
    );

    // ── Offices and units ──
    const district = ok(
      await admin.post('/admin/offices', {
        code: 'COV-D1',
        name: 'Coverage District',
        level: 'DISTRICT_PROVINCIAL',
        parentId: r1.id,
      }),
      'create office',
    );
    ok(
      await admin.send('patch', `/admin/offices/${district['id']}`, {
        name: 'Coverage District A',
      }),
      'office',
    );
    ok(await admin.post(`/admin/offices/${district['id']}/move`, { parentId: r2.id }), 'move');
    const unit = ok(
      await admin.post(`/admin/offices/${district['id']}/units`, { name: 'ICT Unit' }),
      'unit',
    );
    ok(
      await admin.send('patch', `/admin/units/${unit['id']}`, { name: 'ICT Section' }),
      'unit update',
    );
    ok(await admin.send('patch', `/admin/units/${unit['id']}`, { isActive: false }), 'unit off');
    ok(await admin.post(`/admin/offices/${district['id']}/deactivate`), 'office off');

    // ── Catalog and settings ──
    const team = ok(
      await admin.post('/admin/teams', {
        name: 'Coverage Team',
        officeId: nhq.id,
        tier: 1,
        leadUserId: null,
      }),
      'team',
    );
    ok(
      await admin.send('patch', `/admin/teams/${team['id']}`, {
        name: 'Coverage Team A',
        officeId: nhq.id,
        tier: 1,
        leadUserId: null,
      }),
      'team update',
    );
    ok(await admin.send('put', `/admin/teams/${team['id']}/members`, { userIds: [] }), 'members');
    ok(await admin.post(`/admin/teams/${team['id']}/deactivate`), 'team off');
    const system = ok(
      await admin.post('/admin/systems', {
        name: 'Coverage System',
        ownerOfficeId: nhq.id,
        defaultTeamId: null,
      }),
      'system',
    );
    ok(
      await admin.send('patch', `/admin/systems/${system['id']}`, {
        name: 'Coverage System A',
        ownerOfficeId: nhq.id,
        defaultTeamId: null,
      }),
      'system update',
    );
    ok(await admin.post(`/admin/systems/${system['id']}/deactivate`), 'system off');
    const category = ok(
      await admin.post('/admin/categories', { name: 'Coverage', handlingType: 'INQUIRY' }),
      'category',
    );
    ok(
      await admin.send('patch', `/admin/categories/${category['id']}`, {
        name: 'Coverage A',
        handlingType: 'INQUIRY',
      }),
      'category update',
    );
    ok(await admin.post(`/admin/categories/${category['id']}/deactivate`), 'category off');
    ok(
      await admin.send('patch', '/admin/settings/ticket.submissionRateLimitPerHour', {
        value: 1000,
      }),
      'setting',
    );

    // ── Tickets ──
    const agentA = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
    const agentB = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
    const leadUser = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
    const t1 = await createTeam(h.prisma, nhq.id, [agentA.id, agentB.id, leadUser.id]);
    await h.prisma.supportTeam.update({ where: { id: t1.id }, data: { leadUserId: leadUser.id } });
    const cat = await createCatalog(h.prisma, nhq.id, t1.id);
    const other = await createCatalog(h.prisma, nhq.id, t1.id);
    const requester = await signInAs(h, (await createUser(h.prisma, nhq.id)).email);
    const lead = await signInAs(h, leadUser.email);
    const agent = await signInAs(h, agentA.email);
    const triage = await signInAs(
      h,
      (await createUser(h.prisma, nhq.id, ['TRIAGE_OFFICER'])).email,
    );

    const file = ok(await requester.upload(PNG, 'shot.png'), 'upload')['id'] as string;
    const fileTicket = async (attachmentIds: string[] = []) =>
      ok(
        await requester.post('/tickets', {
          categoryId: cat.category.id,
          systemId: cat.system.id,
          subject: 'Coverage ticket',
          description: 'Exercising every audited ticket action.',
          attachmentIds,
        }),
        'ticket',
      )['referenceNumber'] as string;
    const version = async (ref: string) =>
      (await h.prisma.ticket.findUniqueOrThrow({ where: { referenceNumber: ref } })).version;
    const act = async (c: Client, ref: string, action: string, body: object = {}) =>
      ok(
        await c.post(`/tickets/${ref}/actions/${action}`, {
          expectedVersion: await version(ref),
          ...body,
        }),
        action,
      );
    const assignAndStart = async (ref: string) => {
      await act(lead, ref, 'assign', { teamId: t1.id, assigneeId: agentA.id, priority: 'MEDIUM' });
      await act(agent, ref, 'start');
    };

    const a = await fileTicket([file]); // TICKET_CREATED
    await assignAndStart(a); // ASSIGNED, STARTED
    await act(agent, a, 'set-priority', { priority: 'HIGH' }); // PRIORITY_CHANGED
    await act(triage, a, 'reclassify', { systemId: other.system.id }); // RECLASSIFIED
    await act(agent, a, 'escalate', { reason: 'Station-wide', priority: 'CRITICAL' }); // ESCALATED
    await act(lead, a, 'reassign', { assigneeId: agentB.id, reason: 'Workload' }); // REASSIGNED
    await act(lead, a, 'reassign', { assigneeId: agentA.id, reason: 'Back' });
    await act(agent, a, 'await-requester', { message: 'Which browser?' }); // AWAITING_REQUESTER
    await act(agent, a, 'resume'); // RESUMED
    await act(agent, a, 'resolve', { resolutionSummary: 'Fixed the browser cache issue.' }); // RESOLVED
    await act(requester, a, 'confirm'); // CONFIRMED
    ok(await requester.get(`/attachments/${file}/download`), 'download'); // ATTACHMENT_DOWNLOADED
    ok(
      await lead.post(`/tickets/${a}/redactions`, {
        target: 'description',
        reason: 'Personal data',
      }),
      'redact',
    );

    const b = await fileTicket();
    await assignAndStart(b);
    await act(agent, b, 'resolve', { resolutionSummary: 'Restarted the print spooler.' });
    await act(requester, b, 'reopen', { reason: 'It stopped again.' }); // REOPENED

    const c = await fileTicket();
    await act(triage, c, 'reject', { reason: 'DUPLICATE', duplicateOfReference: b }); // REJECTED
    ok(
      await triage.post(`/tickets/${b}/links`, { type: 'RELATED_TO', targetReference: a }),
      'link',
    ); // LINKED

    const d = await fileTicket();
    await assignAndStart(d);
    await act(agent, d, 'resolve', { resolutionSummary: 'Replaced the toner cartridge.' });
    await h.app.get(JobRunner).run('auto-close', new Date(Date.now() + 8 * 86_400_000)); // AUTO_CLOSED

    const seen = new Set(
      (await h.prisma.auditEntry.findMany({ select: { action: true }, distinct: ['action'] })).map(
        (e) => e.action,
      ),
    );
    expect(AUDIT_ACTIONS.filter((x) => !seen.has(x))).toEqual([]);
  });
});
