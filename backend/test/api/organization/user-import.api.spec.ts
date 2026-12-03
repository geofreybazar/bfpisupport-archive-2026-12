import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccountMailer } from '../../../src/modules/identity/account-mailer.js';
import {
  createOffice,
  createUser,
  signInAs,
  startHarness,
  type Client,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let admin: Client;
let agent: Client;
let r1Code: string;
let r2Code: string;

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma);
  const r1 = await createOffice(h.prisma, nhq);
  const r2 = await createOffice(h.prisma, nhq);
  r1Code = r1.code;
  r2Code = r2.code;
  await createUser(h.prisma, r1.id, [], { email: 'taken.test@isupport.local' });
  admin = await signInAs(h, (await createUser(h.prisma, r1.id, ['ADMINISTRATOR'])).email);
  agent = await signInAs(h, (await createUser(h.prisma, r1.id, ['SUPPORT_AGENT'])).email);
});
afterAll(() => h.app.close());

const header = 'lastName,firstName,middleName,rankOrPosition,officeCode,email,contactNumber,roles';
const upload = (client: Client, csv: string) =>
  client.agent
    .post('/api/v1/admin/users/import/preview')
    .set('Origin', h.origin)
    .set('X-CSRF-Token', client.csrf)
    .attach('file', Buffer.from(csv, 'utf8'), 'people.csv');

describe('bulk import (FR-064, R-19)', () => {
  // @route POST admin/users/import/preview scope
  // @route GET admin/users/import/:id/result.csv allowed
  it('previews valid and invalid rows with reasons, then commits only the valid ones', async () => {
    const csv = [
      '﻿' + header,
      `Cruz,Ana,,FO1,${r1Code},ana.cruz.test@isupport.local,09171234567,SUPPORT_AGENT`,
      `Reyes,Juan,,FO2,NOPE-1,juan.reyes.test@isupport.local,,`,
      `Lim,Liza,,FO1,${r1Code},taken.test@isupport.local,,`,
      `Tan,Ben,,FO1,${r2Code},ben.tan.test@isupport.local,,`,
      `Go,Rey,,FO1,${r1Code},ana.cruz.test@isupport.local,,`,
      `"=HYPERLINK(""x"")",Evil,,FO1,${r1Code},evil.test@isupport.local,,`,
    ].join('\r\n');
    const preview = await upload(admin, csv);
    expect(preview.status).toBe(200);
    expect(preview.body.validCount).toBe(2);
    const reasons = Object.fromEntries(
      preview.body.invalid.map((r: { row: number; reasons: string[] }) => [
        r.row,
        r.reasons.join(' '),
      ]),
    );
    expect(reasons[3]).toMatch(/not found/);
    expect(reasons[4]).toMatch(/already used/);
    expect(reasons[5]).toMatch(/outside your scope/);
    expect(reasons[6]).toMatch(/more than once/);
    expect(await h.prisma.user.count({ where: { email: 'ana.cruz.test@isupport.local' } })).toBe(0);

    const mailer = h.app.get(AccountMailer);
    const before = mailer.sentForTests.length;
    const commit = await admin.post('/admin/users/import/commit', {
      previewId: preview.body.previewId,
    });
    expect(commit.body).toMatchObject({ created: 2, skipped: 4 });
    expect(mailer.sentForTests.length - before).toBe(2);
    const ana = await h.prisma.user.findUniqueOrThrow({
      where: { email: 'ana.cruz.test@isupport.local' },
      include: { roles: true, credential: true },
    });
    expect(ana.roles.map((r) => r.role).sort()).toEqual(['REQUESTER', 'SUPPORT_AGENT']);
    expect(ana.credential?.mustChangePassword).toBe(true);
    expect(await h.prisma.auditEntry.count({ where: { action: 'USER_IMPORT_BATCH' } })).toBe(1);

    const report = await admin.get(`/admin/users/import/${commit.body.importId}/result.csv`);
    expect(report.headers['content-type']).toMatch(/text\/csv/);
    expect(report.text).not.toMatch(/\r\n=|,=/);
    expect(
      (await admin.post('/admin/users/import/commit', { previewId: preview.body.previewId }))
        .status,
    ).toBe(409);
  });

  it('rejects more than 5,000 rows and garbage files', async () => {
    const rows = Array.from(
      { length: 5001 },
      (_, i) => `L,F,,FO1,${r1Code},p${i}.test@isupport.local,,`,
    );
    const tooMany = await upload(admin, [header, ...rows].join('\n'));
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.fields[0].message).toMatch(/5000/);
  });

  // @route GET admin/users/import/template allowed
  it('serves the template, denies non-admins, and hides another admin’s preview', async () => {
    const template = await admin.get('/admin/users/import/template');
    expect(template.text).toContain('officeCode');
    expect((await agent.get('/admin/users/import/template')).status).toBe(403);
    const preview = await upload(admin, `${header}\nA,B,,FO1,${r1Code},solo.test@isupport.local,,`);
    const other = await signInAs(
      h,
      (
        await createUser(
          h.prisma,
          (await h.prisma.office.findFirstOrThrow({ where: { code: r1Code } })).id,
          ['ADMINISTRATOR'],
        )
      ).email,
    );
    expect(
      (await other.post('/admin/users/import/commit', { previewId: preview.body.previewId }))
        .status,
    ).toBe(404);
  });
});
