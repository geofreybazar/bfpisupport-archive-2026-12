import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Client,
  createOffice,
  createUser,
  signInAs,
  startHarness,
  TEST_PASSWORD,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let nhq: Awaited<ReturnType<typeof createOffice>>;
let r1: typeof nhq;
let r2: typeof nhq;
let admin: Client;
let adminId: string;
let agent: Client;

beforeAll(async () => {
  h = await startHarness();
  nhq = await createOffice(h.prisma, undefined, 'NHQ');
  r1 = await createOffice(h.prisma, nhq, 'Region 1');
  r2 = await createOffice(h.prisma, nhq, 'Region 2');
  const a = await createUser(h.prisma, r1.id, ['ADMINISTRATOR']);
  adminId = a.id;
  admin = await signInAs(h, a.email);
  agent = await signInAs(h, (await createUser(h.prisma, r1.id, ['SUPPORT_AGENT'])).email);
});
afterAll(() => h.app.close());

const newUser = (over: Record<string, unknown> = {}) => ({
  email: `new${Math.random().toString(36).slice(2, 8)}.test@isupport.local`,
  firstName: 'Maria',
  lastName: 'Santos',
  rankOrPosition: 'FO1',
  officeId: r1.id,
  roles: ['SUPPORT_AGENT'],
  ...over,
});

describe('/admin/users (FR-064–FR-066, US6)', () => {
  it('creates a user in scope with REQUESTER implied, a forced password change, an INITIAL_SET link and an audit row', async () => {
    const res = await admin.post('/admin/users', newUser());
    expect(res.status).toBe(201);
    expect(res.body.roles.sort()).toEqual(['REQUESTER', 'SUPPORT_AGENT']);
    expect(res.body.mustChangePassword).toBe(true);
    expect(res.body).not.toHaveProperty('credential');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2b\$/);
    expect(
      await h.prisma.passwordToken.count({
        where: { userId: res.body.id, purpose: 'INITIAL_SET' },
      }),
    ).toBe(1);
    expect(
      await h.prisma.auditEntry.count({ where: { action: 'USER_CREATED', targetId: res.body.id } }),
    ).toBe(1);
  });

  // @route POST admin/users scope
  it('refuses offices outside the admin’s scope and units of another office', async () => {
    const outside = await admin.post('/admin/users', newUser({ officeId: r2.id }));
    expect(outside.status).toBe(400);
    expect(outside.body.error.fields[0].path).toBe('officeId');

    const unit = await h.prisma.unit.create({ data: { officeId: nhq.id, name: 'NHQ ICT' } });
    const wrongUnit = await admin.post('/admin/users', newUser({ unitId: unit.id }));
    expect(wrongUnit.body.error.fields[0].path).toBe('unitId');
  });

  it('rejects fields FR-066 does not allow and duplicate emails', async () => {
    expect((await admin.post('/admin/users', newUser({ birthDate: '1990-01-01' }))).status).toBe(
      400,
    );
    const body = newUser();
    await admin.post('/admin/users', body);
    const dup = await admin.post('/admin/users', body);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
  });

  // @route GET admin/users allowed scope
  // @route GET admin/users/:id allowed
  it('lists and searches only in scope, and returns 404 for an out-of-scope user', async () => {
    const outsider = await createUser(h.prisma, r2.id);
    const list = await admin.get('/admin/users?q=Santos&pageSize=100');
    expect(list.status).toBe(200);
    expect(list.body.total).toBeGreaterThan(0);
    expect(list.body.items.every((u: { office: { id: number } }) => u.office.id === r1.id)).toBe(
      true,
    );
    expect((await admin.get(`/admin/users/${outsider.id}`)).status).toBe(404);
    expect(
      (await admin.send('put', `/admin/users/${outsider.id}/roles`, { roles: ['ADMINISTRATOR'] }))
        .status,
    ).toBe(404);
  });

  it('denies roles without admin.users', async () => {
    expect((await agent.get('/admin/users')).status).toBe(403);
    expect((await agent.post('/admin/users', newUser())).status).toBe(403);
  });

  it('changes roles, ends the user’s sessions and audits before/after', async () => {
    const target = await createUser(h.prisma, r1.id, ['SUPPORT_AGENT']);
    const session = await signInAs(h, target.email);
    const res = await admin.send('put', `/admin/users/${target.id}/roles`, {
      roles: ['TEAM_LEAD'],
    });
    expect(res.status).toBe(200);
    expect(res.body.roles.sort()).toEqual(['REQUESTER', 'TEAM_LEAD']);
    expect((await session.get('/auth/me')).status).toBe(401);
    const entry = await h.prisma.auditEntry.findFirstOrThrow({
      where: { action: 'USER_ROLES_CHANGED', targetId: target.id },
    });
    expect(entry.before).toEqual({ roles: 'REQUESTER,SUPPORT_AGENT' });
    expect(entry.after).toEqual({ roles: 'REQUESTER,TEAM_LEAD' });
  });

  it('will not let an admin remove their own admin role or deactivate themselves', async () => {
    expect((await admin.send('put', `/admin/users/${adminId}/roles`, { roles: [] })).status).toBe(
      400,
    );
    expect((await admin.post(`/admin/users/${adminId}/deactivate`)).status).toBe(400);
  });

  it('deactivates: the user cannot sign in, sessions end, history stays (US6 scenario 2)', async () => {
    const target = await createUser(h.prisma, r1.id);
    const session = await signInAs(h, target.email);
    const res = await admin.post(`/admin/users/${target.id}/deactivate`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('DEACTIVATED');
    expect((await session.get('/auth/me')).status).toBe(401);
    const again = await new Client(h)
      .init()
      .then((c) => c.post('/auth/sign-in', { email: target.email, password: TEST_PASSWORD }));
    expect(again.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(await h.prisma.user.count({ where: { id: target.id } })).toBe(1);

    const back = await admin.post(`/admin/users/${target.id}/reactivate`);
    expect(back.body.status).toBe('ACTIVE');
  });

  // @route POST admin/users/:id/reset-password allowed
  it('resets a password to a one-time temporary password that must be changed', async () => {
    const target = await createUser(h.prisma, r1.id);
    const res = await admin.post(`/admin/users/${target.id}/reset-password`);
    expect(res.status).toBe(200);
    expect(res.body.temporaryPassword).toEqual(expect.any(String));
    const session = await signInAs(h, target.email, res.body.temporaryPassword);
    expect((await session.get('/auth/me')).body.mustChangePassword).toBe(true);
    expect(
      await h.prisma.auditEntry.count({
        where: { action: 'AUTH_PASSWORD_RESET', targetId: target.id },
      }),
    ).toBe(1);
  });

  it('unlocks and resets MFA with audit rows', async () => {
    const target = await createUser(h.prisma, r1.id);
    await h.prisma.credential.update({
      where: { userId: target.id },
      data: {
        lockedUntil: new Date(Date.now() + 600_000),
        mfaSecretEnc: 'x',
        mfaEnabledAt: new Date(),
      },
    });
    expect((await admin.post(`/admin/users/${target.id}/unlock`)).status).toBe(204);
    expect((await admin.post(`/admin/users/${target.id}/reset-mfa`)).status).toBe(204);
    const cred = await h.prisma.credential.findUniqueOrThrow({ where: { userId: target.id } });
    expect(cred.lockedUntil).toBeNull();
    expect(cred.mfaSecretEnc).toBeNull();
    expect(
      await h.prisma.auditEntry.count({
        where: { action: { in: ['AUTH_UNLOCKED', 'AUTH_MFA_RESET'] }, targetId: target.id },
      }),
    ).toBe(2);
  });
});
