import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFirstAdmin } from '../../../src/cli/first-admin.js';
import { Client, signInAs, startHarness, type Harness } from '../support/harness.js';

// T146: the production setup command creates NHQ, the categories and the first Administrator once.
let h: Harness;
beforeAll(async () => {
  h = await startHarness();
});
afterAll(() => h.app.close());

const input = {
  email: 'first.admin@bfp.gov.ph',
  firstName: 'Juan',
  lastName: 'Dela Cruz',
  rankOrPosition: 'FO3, ICT',
};

describe('createFirstAdmin (setup command)', () => {
  it('creates NHQ, the 8 categories and an Administrator who sets a password through the link', async () => {
    const { link } = await createFirstAdmin(h.app, input);

    const nhq = await h.prisma.office.findFirstOrThrow({ where: { level: 'NHQ' } });
    expect(nhq.path).toBe(`/${nhq.id}/`);
    expect(await h.prisma.category.count()).toBe(8);
    const admin = await h.prisma.user.findUniqueOrThrow({
      where: { email: input.email },
      include: { roles: true },
    });
    expect(admin.officeId).toBe(nhq.id);
    expect(admin.roles.map((r) => r.role).sort()).toEqual(['ADMINISTRATOR', 'REQUESTER']);
    expect(await h.prisma.emailOutbox.count({ where: { toUserId: admin.id } })).toBe(1);
    expect(
      await h.prisma.auditEntry.count({ where: { action: 'USER_CREATED', targetId: admin.id } }),
    ).toBe(1);

    const token = link.split('/reset-password/')[1]!;
    const client = await new Client(h).init();
    const res = await client.post('/auth/reset-password', {
      token,
      newPassword: 'first admin passphrase',
    });
    expect(res.status).toBe(204);
    await signInAs(h, input.email, 'first admin passphrase');
  });

  it('refuses a second run and leaves everything as it was', async () => {
    await expect(createFirstAdmin(h.app, { ...input, email: 'second@bfp.gov.ph' })).rejects.toThrow(
      /already exists/,
    );
    expect(await h.prisma.user.count()).toBe(1);
    expect(await h.prisma.office.count()).toBe(1);
    expect(await h.prisma.category.count()).toBe(8);
  });
});
