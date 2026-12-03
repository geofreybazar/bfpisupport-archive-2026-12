import request from 'supertest';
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

beforeAll(async () => {
  h = await startHarness();
  nhq = await createOffice(h.prisma);
});
afterAll(() => h.app.close());

const cookieNames = (res: request.Response) =>
  ((res.headers['set-cookie'] as unknown as string[] | undefined) ?? []).map(
    (c) => c.split('=')[0],
  );

describe('POST /auth/sign-in', () => {
  // @route GET health allowed
  // @route GET auth/csrf allowed
  // @route POST auth/sign-out allowed
  it('answers health and CSRF without a session, and sign-out ends the session', async () => {
    expect((await request(h.app.getHttpServer()).get('/api/v1/health')).status).toBe(200);
    const csrf = await request(h.app.getHttpServer()).get('/api/v1/auth/csrf');
    expect(csrf.status).toBe(204);
    expect(cookieNames(csrf)).toContain('csrf_token');
    const user = await createUser(h.prisma, nhq.id);
    const client = await signInAs(h, user.email);
    expect((await client.post('/auth/sign-out')).status).toBe(204);
    expect((await client.get('/auth/me')).status).toBe(401);
  });

  // @route GET auth/me allowed
  it('sets httpOnly session cookies and a CSRF cookie, and audits success', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const client = await new Client(h).init();
    const res = await client.post('/auth/sign-in', { email: user.email, password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mfaRequired: false });
    expect(cookieNames(res)).toEqual(
      expect.arrayContaining(['access_token', 'refresh_token', 'csrf_token']),
    );
    const access = (res.headers['set-cookie'] as unknown as string[]).find((c) =>
      c.startsWith('access_token='),
    )!;
    expect(access).toMatch(/HttpOnly/);
    expect(access).toMatch(/SameSite=Strict/);
    expect(
      await h.prisma.auditEntry.count({
        where: { action: 'AUTH_LOGIN_SUCCESS', actorId: user.id },
      }),
    ).toBe(1);

    const me = await client.get('/auth/me');
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ id: user.id, roles: ['REQUESTER'], mfaEnabledAt: null });
    expect(me.body).toHaveProperty('passwordChangedAt');
    expect(me.body).toHaveProperty('contactNumber');
    expect(me.body).not.toHaveProperty('passwordHash');
  });

  it('gives the same answer for an unknown email and a wrong password', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const client = await new Client(h).init();
    const unknown = await client.post('/auth/sign-in', {
      email: 'nobody.test@isupport.local',
      password: 'whatever-pass',
    });
    const wrong = await client.post('/auth/sign-in', {
      email: user.email,
      password: 'wrong-password!',
    });

    for (const res of [unknown, wrong]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
    expect(unknown.body.error.message).toBe(wrong.body.error.message);

    const failure = await h.prisma.auditEntry.findFirst({
      where: { action: 'AUTH_LOGIN_FAILED', actorId: null },
    });
    expect(failure?.actorEmailHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify({ ...failure, id: String(failure?.id) })).not.toContain('nobody.test');
  });

  it('locks the account after 5 failures, even for the right password, and audits the lock', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const client = await new Client(h).init();
    for (let i = 0; i < 4; i += 1) {
      expect(
        (await client.post('/auth/sign-in', { email: user.email, password: 'wrong-password!' }))
          .status,
      ).toBe(401);
    }
    const fifth = await client.post('/auth/sign-in', {
      email: user.email,
      password: 'wrong-password!',
    });
    expect(fifth.status).toBe(403);
    expect(fifth.body.error.code).toBe('ACCOUNT_LOCKED');
    expect(fifth.body.error.retryAfterSeconds).toBeGreaterThan(0);

    const right = await client.post('/auth/sign-in', {
      email: user.email,
      password: TEST_PASSWORD,
    });
    expect(right.body.error.code).toBe('ACCOUNT_LOCKED');
    expect(
      await h.prisma.auditEntry.count({ where: { action: 'AUTH_LOCKED', actorId: user.id } }),
    ).toBe(1);
  });

  it('rejects a POST without the CSRF token or from another origin', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const app = h.app.getHttpServer();
    const noToken = await request(app)
      .post('/api/v1/auth/sign-in')
      .set('Origin', h.origin)
      .send({ email: user.email, password: TEST_PASSWORD });
    expect(noToken.status).toBe(403);
    expect(noToken.body.error.code).toBe('CSRF_INVALID');

    const client = await new Client(h).init();
    const csrf = await client.get('/auth/csrf');
    const token = (csrf.headers['set-cookie'] as unknown as string[])[0]!
      .split(';')[0]!
      .split('=')[1]!;
    const foreign = await client.agent
      .post('/api/v1/auth/sign-in')
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', token)
      .send({ email: user.email, password: TEST_PASSWORD });
    expect(foreign.body.error.code).toBe('CSRF_INVALID');
  });

  it('rejects unknown body keys (strict schemas)', async () => {
    const client = await new Client(h).init();
    const res = await client.post('/auth/sign-in', {
      email: 'a.test@isupport.local',
      password: 'x',
      admin: true,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });
});

describe('POST /auth/refresh', () => {
  const cookieValue = (res: request.Response, name: string) =>
    (res.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith(`${name}=`))!
      .split(';')[0]!
      .slice(name.length + 1);

  // @route POST auth/refresh allowed
  it('rotates the refresh token, and replaying a rotated token revokes the whole family', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const client = await new Client(h).init();
    const signIn = await client.post('/auth/sign-in', {
      email: user.email,
      password: TEST_PASSWORD,
    });
    const stolen = cookieValue(signIn, 'refresh_token');

    const rotated = await client.post('/auth/refresh');
    expect(rotated.status).toBe(204);
    expect(cookieValue(rotated, 'refresh_token')).not.toBe(stolen);

    // An attacker replays the old token: rejected, and the family is revoked.
    const replay = await request(h.app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', h.origin)
      .set('Cookie', `refresh_token=${stolen}; csrf_token=t`)
      .set('X-CSRF-Token', 't');
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('UNAUTHENTICATED');

    // The legitimate user's newer token is now dead too.
    expect((await client.post('/auth/refresh')).status).toBe(401);
    expect((await client.get('/auth/me')).status).toBe(401);
  });

  it('never extends the session past 7 days from sign-in', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const client = await signInAs(h, user.email);
    await h.prisma.refreshToken.updateMany({
      where: { userId: user.id },
      data: { familyExpiresAt: new Date(Date.now() - 1000) },
    });
    expect((await client.post('/auth/refresh')).status).toBe(401);
  });
});

describe('forced password change', () => {
  it('allows /auth/me, enforces the policy, and clears the flag after a valid change', async () => {
    const user = await createUser(h.prisma, nhq.id, [], { mustChangePassword: true });
    const client = await signInAs(h, user.email);

    const me = await client.get('/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.mustChangePassword).toBe(true);

    const weak = await client.post('/auth/change-password', {
      currentPassword: TEST_PASSWORD,
      newPassword: 'short',
    });
    expect(weak.status).toBe(400);
    expect(weak.body.error.fields[0].path).toBe('newPassword');

    const ok = await client.post('/auth/change-password', {
      currentPassword: TEST_PASSWORD,
      newPassword: 'a much better passphrase',
    });
    expect(ok.status).toBe(204);
    expect((await client.get('/auth/me')).body.mustChangePassword).toBe(false);
    expect(
      await h.prisma.auditEntry.count({
        where: { action: 'AUTH_PASSWORD_CHANGED', actorId: user.id },
      }),
    ).toBe(1);
  });

  it('ends the user’s other sessions when the password changes', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const laptop = await signInAs(h, user.email);
    const phone = await signInAs(h, user.email);
    await laptop.post('/auth/change-password', {
      currentPassword: TEST_PASSWORD,
      newPassword: 'another fine passphrase',
    });

    expect((await phone.get('/auth/me')).body.error.code).toBe('UNAUTHENTICATED');
    expect((await laptop.get('/auth/me')).status).toBe(200);
  });
});

describe('deactivated users', () => {
  it('lose access on the next request', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const client = await signInAs(h, user.email);
    await h.prisma.user.update({ where: { id: user.id }, data: { status: 'DEACTIVATED' } });
    expect((await client.get('/auth/me')).body.error.code).toBe('UNAUTHENTICATED');
    expect(
      (
        await new Client(h)
          .init()
          .then((c) => c.post('/auth/sign-in', { email: user.email, password: TEST_PASSWORD }))
      ).body.error.code,
    ).toBe('INVALID_CREDENTIALS');
  });
});
