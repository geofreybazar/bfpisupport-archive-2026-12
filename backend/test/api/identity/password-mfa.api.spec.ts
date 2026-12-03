import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccountMailer } from '../../../src/modules/identity/account-mailer.js';
import { SettingsService } from '../../../src/modules/settings/settings.service.js';
import { base32Decode, totp } from '../../../src/modules/identity/domain/totp.js';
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
let mailer: AccountMailer;

beforeAll(async () => {
  h = await startHarness();
  nhq = await createOffice(h.prisma);
  mailer = h.app.get(AccountMailer);
});
afterAll(() => h.app.close());

const lastLinkToken = () => mailer.sentForTests.at(-1)!.link.split('/reset-password/')[1]!;

describe('forgot and reset password (FR-065a)', () => {
  // @route POST auth/forgot-password allowed
  it('answers identically for known and unknown emails and emails only real accounts', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const client = await new Client(h).init();
    const before = mailer.sentForTests.length;
    const known = await client.post('/auth/forgot-password', { email: user.email });
    const unknown = await client.post('/auth/forgot-password', {
      email: 'ghost.test@isupport.local',
    });
    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(known.body).toEqual(unknown.body);
    expect(mailer.sentForTests.length).toBe(before + 1);
  });

  it('sets a new password once with a valid link; the link cannot be reused; sessions end', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const oldSession = await signInAs(h, user.email);
    const client = await new Client(h).init();
    await client.post('/auth/forgot-password', { email: user.email });
    const token = lastLinkToken();

    const weak = await client.post('/auth/reset-password', { token, newPassword: 'too-short' });
    expect(weak.body.error.fields[0].path).toBe('newPassword');

    expect(
      (await client.post('/auth/reset-password', { token, newPassword: 'a fresh new passphrase' }))
        .status,
    ).toBe(204);
    expect(
      (
        await client.post('/auth/reset-password', {
          token,
          newPassword: 'another fresh passphrase',
        })
      ).body.error.fields[0].path,
    ).toBe('token');
    expect((await oldSession.get('/auth/me')).status).toBe(401);
    await signInAs(h, user.email, 'a fresh new passphrase');
    expect(
      await h.prisma.auditEntry.count({
        where: { action: 'AUTH_PASSWORD_RESET', targetId: user.id },
      }),
    ).toBe(1);
  });

  it('invalidates earlier links when a new one is issued, and expires links', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const client = await new Client(h).init();
    await client.post('/auth/forgot-password', { email: user.email });
    const first = lastLinkToken();
    await client.post('/auth/forgot-password', { email: user.email });
    const second = lastLinkToken();
    expect(
      (
        await client.post('/auth/reset-password', {
          token: first,
          newPassword: 'a fresh new passphrase',
        })
      ).status,
    ).toBe(400);

    await h.prisma.passwordToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(
      (
        await client.post('/auth/reset-password', {
          token: second,
          newPassword: 'a fresh new passphrase',
        })
      ).status,
    ).toBe(400);
  });

  it('limits reset emails to 3 per 15 minutes per account', async () => {
    const user = await createUser(h.prisma, nhq.id);
    const client = await new Client(h).init();
    const before = mailer.sentForTests.length;
    for (let i = 0; i < 5; i += 1)
      expect((await client.post('/auth/forgot-password', { email: user.email })).status).toBe(202);
    expect(mailer.sentForTests.length - before).toBe(3);
  });
});

describe('MFA for administrators (FR-065b)', () => {
  // @route POST auth/mfa/verify allowed
  it('forces enrolment when required, then challenges at sign-in; recovery codes work once', async () => {
    await h.prisma.setting.update({
      where: { key: 'security.mfaRequiredForAdmins' },
      data: { value: true },
    });
    h.app.get(SettingsService).invalidate();
    const admin = await createUser(h.prisma, nhq.id, ['ADMINISTRATOR']);
    const session = await signInAs(h, admin.email);

    const blocked = await session.get('/admin/users');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('MFA_ENROLLMENT_REQUIRED');
    expect((await session.get('/auth/me')).body.mfaEnrollmentRequired).toBe(true);

    const enroll = await session.post('/auth/mfa/enroll');
    expect(enroll.body.otpauthUri).toMatch(/^otpauth:\/\/totp\/iSUPPORT/);
    const secret = base32Decode(enroll.body.secretForManualEntry);
    expect((await session.post('/auth/mfa/activate', { code: '000000' })).status).toBe(400);
    const activated = await session.post('/auth/mfa/activate', { code: totp(secret, new Date()) });
    expect(activated.body.recoveryCodes).toHaveLength(10);
    // W9 profile shows the MFA state.
    expect((await session.get('/auth/me')).body.mfaEnabledAt).toEqual(expect.any(String));
    expect((await session.get('/admin/users')).status).toBe(200);

    // Next sign-in: password, then the second factor.
    const client = await new Client(h).init();
    const step1 = await client.post('/auth/sign-in', {
      email: admin.email,
      password: TEST_PASSWORD,
    });
    expect(step1.body).toMatchObject({ mfaRequired: true, challengeId: expect.any(String) });
    expect((await client.get('/auth/me')).status).toBe(401);
    const wrong = await client.post('/auth/mfa/verify', {
      challengeId: step1.body.challengeId,
      code: '123456',
    });
    expect(wrong.body.error.code).toBe('MFA_REQUIRED');
    const ok = await client.post('/auth/mfa/verify', {
      challengeId: step1.body.challengeId,
      code: totp(secret, new Date()),
    });
    expect(ok.status).toBe(204);
    expect((await client.get('/auth/me')).status).toBe(200);

    const recovery = activated.body.recoveryCodes[0];
    const other = await new Client(h).init();
    const c1 = (await other.post('/auth/sign-in', { email: admin.email, password: TEST_PASSWORD }))
      .body.challengeId;
    expect((await other.post('/auth/mfa/verify', { challengeId: c1, code: recovery })).status).toBe(
      204,
    );
    const third = await new Client(h).init();
    const c2 = (await third.post('/auth/sign-in', { email: admin.email, password: TEST_PASSWORD }))
      .body.challengeId;
    expect(
      (await third.post('/auth/mfa/verify', { challengeId: c2, code: recovery })).body.error.code,
    ).toBe('MFA_REQUIRED');

    expect(
      await h.prisma.auditEntry.count({
        where: { action: 'AUTH_MFA_ENROLLED', targetId: admin.id },
      }),
    ).toBe(1);
    expect(
      await h.prisma.auditEntry.count({ where: { action: 'AUTH_MFA_FAILED', targetId: admin.id } }),
    ).toBe(2);
  });

  it('rejects a forged or expired challenge', async () => {
    const client = await new Client(h).init();
    const res = await client.post('/auth/mfa/verify', {
      challengeId: 'not-a-real-challenge',
      code: '123456',
    });
    expect(res.status).toBe(401);
  });
});
