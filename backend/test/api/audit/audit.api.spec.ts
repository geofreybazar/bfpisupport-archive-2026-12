import { DiscoveryService, Reflector } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collectRouteAuth } from '../../../src/common/security/route-auth-check.js';
import {
  createOffice,
  createUser,
  signInAs,
  startHarness,
  type Client,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let nhqAuditor: Client;
let r1Auditor: Client;
let admin: Client;
let agent: Client;
let nhq: Awaited<ReturnType<typeof createOffice>>;
let r1: typeof nhq;
let r2: typeof nhq;
let r1UserId: string;

const today = () => new Date().toISOString().slice(0, 10);
const range = `from=${new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)}&to=${new Date(
  Date.now() + 86_400_000,
)
  .toISOString()
  .slice(0, 10)}`;

beforeAll(async () => {
  h = await startHarness();
  nhq = await createOffice(h.prisma, undefined, 'NHQ');
  r1 = await createOffice(h.prisma, nhq, 'Region 1');
  r2 = await createOffice(h.prisma, nhq, 'Region 2');
  const adminUser = await createUser(h.prisma, nhq.id, ['ADMINISTRATOR']);
  admin = await signInAs(h, adminUser.email);
  nhqAuditor = await signInAs(h, (await createUser(h.prisma, nhq.id, ['AUDITOR'])).email);
  r1Auditor = await signInAs(h, (await createUser(h.prisma, r1.id, ['AUDITOR'])).email);
  agent = await signInAs(h, (await createUser(h.prisma, r1.id, ['SUPPORT_AGENT'])).email);
  // Entries in R1, R2 and Bureau-wide (no office).
  r1UserId = (await createUser(h.prisma, r1.id)).id;
  await admin.send('patch', `/admin/users/${r1UserId}`, {
    firstName: 'Renamed',
    lastName: 'Person',
    rankOrPosition: 'FO1',
    officeId: r1.id,
  });
  const r2User = await createUser(h.prisma, r2.id);
  await admin.post(`/admin/users/${r2User.id}/deactivate`);
  await admin.send('patch', '/admin/settings/ticket.reopenWindowDays', { value: 10 });
});
afterAll(() => h.app.close());

const actions = (body: { items: { action: string }[] }) => body.items.map((i) => i.action);

describe('GET /audit (FR-060, US7 scenario 1)', () => {
  // @route GET audit allowed
  it('lets an NHQ auditor and an administrator search everything, including Bureau-wide entries', async () => {
    for (const c of [nhqAuditor, admin]) {
      const res = await c.get(`/audit?${range}`);
      expect(res.status).toBe(200);
      expect(actions(res.body)).toEqual(
        expect.arrayContaining(['USER_UPDATED', 'USER_DEACTIVATED', 'SETTING_CHANGED']),
      );
    }
  });

  // @route GET audit scope
  it('scopes a regional auditor to their region and hides Bureau-wide entries (PO 2026-12-03)', async () => {
    const res = await r1Auditor.get(`/audit?${range}&pageSize=100`);
    expect(res.status).toBe(200);
    expect(actions(res.body)).toContain('USER_UPDATED');
    expect(actions(res.body)).not.toContain('USER_DEACTIVATED');
    expect(actions(res.body)).not.toContain('SETTING_CHANGED');
  });

  it('denies an agent', async () => {
    expect((await agent.get(`/audit?${range}`)).status).toBe(403);
  });

  it('requires a date range of at most 366 days', async () => {
    expect((await nhqAuditor.get('/audit')).status).toBe(400);
    const tooLong = await nhqAuditor.get('/audit?from=2025-01-01&to=2026-12-03');
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.fields[0].path).toBe('to');
    expect((await nhqAuditor.get(`/audit?from=${today()}&to=2026-01-01`)).status).toBe(400);
  });

  it('filters by action, actor, target, and names the actor', async () => {
    const byAction = await nhqAuditor.get(`/audit?${range}&action=SETTING_CHANGED`);
    expect(actions(byAction.body)).toEqual(['SETTING_CHANGED']);
    expect(byAction.body.items[0]).toMatchObject({
      actor: { name: expect.any(String), email: expect.stringContaining('@') },
      targetType: 'Setting',
      targetId: 'ticket.reopenWindowDays',
      before: { value: 7 },
      after: { value: 10 },
    });
    const byTarget = await nhqAuditor.get(`/audit?${range}&targetType=User&targetId=${r1UserId}`);
    expect(actions(byTarget.body)).toEqual(['USER_UPDATED']);
    const byActor = await nhqAuditor.get(`/audit?${range}&actor=renamed`);
    expect(byActor.body.items).toEqual([]);
    const byAdmin = await nhqAuditor.get(
      `/audit?${range}&actor=${encodeURIComponent(byAction.body.items[0].actor.email)}`,
    );
    expect(byAdmin.body.total).toBeGreaterThanOrEqual(3);
  });
});

describe('tamper resistance (US7 scenario 2, R-17)', () => {
  it('exposes no route that writes or deletes audit entries', async () => {
    const routes = collectRouteAuth(h.app.get(DiscoveryService), h.app.get(Reflector))
      .map((r) => r.route)
      .filter((r) => /audit/i.test(r));
    expect(routes).toEqual(['GET admin/:resource/:id/audit', 'GET audit//']);
    expect(routes.every((r) => r.startsWith('GET '))).toBe(true);
  });

  it('refuses a direct UPDATE or DELETE in the database', async () => {
    // The REVOKE stops it first (permission denied); the trigger is the second line (R-17).
    const refused = /permission denied|append-only/;
    await expect(
      h.prisma.$executeRaw`UPDATE "AuditEntry" SET "action" = 'AUTH_LOGIN_SUCCESS'`,
    ).rejects.toThrow(refused);
    await expect(h.prisma.$executeRaw`DELETE FROM "AuditEntry"`).rejects.toThrow(refused);
  });
});
