import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SettingsService } from '../../../src/modules/settings/settings.service.js';
import { MalwareScanner } from '../../../src/modules/attachments/scanner/malware-scanner.js';
import {
  createCatalog,
  createOffice,
  createTeam,
  createUser,
  EICAR,
  PNG,
  signInAs,
  startHarness,
  type Client,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let requester: Client;
let otherRequester: Client;
let agent: Client;
let catalog: Awaited<ReturnType<typeof createCatalog>>;

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma, undefined, 'NHQ');
  const r1 = await createOffice(h.prisma, nhq, 'Region 1');
  const agentUser = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
  const team = await createTeam(h.prisma, nhq.id, [agentUser.id]);
  catalog = await createCatalog(h.prisma, nhq.id, team.id);
  requester = await signInAs(h, (await createUser(h.prisma, r1.id)).email);
  otherRequester = await signInAs(h, (await createUser(h.prisma, r1.id)).email);
  agent = await signInAs(h, agentUser.email);
});
afterAll(() => h.app.close());

async function setSetting(key: string, value: unknown) {
  await h.prisma.setting.upsert({
    where: { key },
    create: { key, value: value as never },
    update: { value: value as never },
  });
  h.app.get(SettingsService).invalidate();
}

const submit = (client: Client, attachmentIds: string[]) =>
  client.post('/tickets', {
    categoryId: catalog.category.id,
    systemId: catalog.system.id,
    subject: 'Screen freezes on save',
    description: 'The FIIS form freezes every time I press Save.',
    attachmentIds,
  });

describe('GET /catalog/attachment-limits (FileUpload hints)', () => {
  // @route GET catalog/attachment-limits allowed
  it('gives any signed-in user the live limits, never other settings', async () => {
    await setSetting('attachment.maxPerMessage', 3);
    const res = await requester.get('/catalog/attachment-limits');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      maxBytes: 10 * 1024 * 1024,
      maxPerMessage: 3,
      maxPerTicket: 20,
      allowedKinds: expect.arrayContaining(['png', 'pdf']),
    });
    await setSetting('attachment.maxPerMessage', 5);
  });
});

describe('POST /attachments (FR-005, R-11)', () => {
  it('stages a clean file for its uploader with the detected type and a safe name', async () => {
    const res = await requester.upload(PNG, '..\\..\\screen shot.png');
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      name: 'screen shot.png',
      mimeType: 'image/png',
      sizeBytes: PNG.length,
      scanStatus: 'CLEAN',
    });
    const row = await h.prisma.attachment.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row.ticketId).toBeNull();
    expect(row.stagedExpiresAt).not.toBeNull();
    expect(row.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('refuses a file over the size limit with 413', async () => {
    await setSetting('attachment.maxBytes', 1024);
    const res = await requester.upload(Buffer.concat([PNG, Buffer.alloc(2048)]), 'big.png');
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('ATTACHMENT_TOO_LARGE');
    await setSetting('attachment.maxBytes', 10 * 1024 * 1024);
  });

  it('refuses a type that is not allowed with 415, judged by content', async () => {
    const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200)]);
    const res = await requester.upload(exe, 'invoice.pdf');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('ATTACHMENT_TYPE_NOT_ALLOWED');
  });

  it('refuses a type the administrator switched off', async () => {
    await setSetting('attachment.allowedKinds', ['pdf']);
    expect((await requester.upload(PNG, 'a.png')).status).toBe(415);
    await setSetting('attachment.allowedKinds', [
      'png',
      'jpeg',
      'webp',
      'pdf',
      'docx',
      'xlsx',
      'pptx',
      'txt',
      'log',
    ]);
  });

  it('rejects malware (EICAR) with 422 and keeps nothing', async () => {
    const before = await h.prisma.attachment.count();
    const res = await requester.upload(EICAR, 'eicar.txt');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('ATTACHMENT_REJECTED');
    expect(await h.prisma.attachment.count()).toBe(before);
  });

  it('marks the file PENDING_SCAN when the scanner is down, and it cannot be attached', async () => {
    const scanner = h.app.get(MalwareScanner);
    vi.spyOn(scanner, 'scan').mockRejectedValueOnce(new Error('clamd unreachable'));
    const res = await requester.upload(PNG, 'later.png');
    expect(res.status).toBe(201);
    expect(res.body.scanStatus).toBe('PENDING_SCAN');
    const created = await submit(requester, [res.body.id]);
    expect(created.status).toBe(400);
    expect(created.body.error.fields[0].path).toBe('attachmentIds');
  });

  // @route DELETE attachments/:id allowed
  it('lets only the uploader delete a staged file', async () => {
    const { body } = await requester.upload(PNG, 'mine.png');
    expect((await otherRequester.send('delete', `/attachments/${body.id}`)).status).toBe(404);
    expect((await requester.send('delete', `/attachments/${body.id}`)).status).toBe(204);
    expect(await h.prisma.attachment.findUnique({ where: { id: body.id } })).toBeNull();
  });
});

describe('GET /attachments/:id/download (FR-005, FR-060)', () => {
  // @route GET attachments/:id/download allowed
  it('serves an attached file to anyone who can see the ticket, safely and audited', async () => {
    const { body: file } = await requester.upload(PNG, 'proof.png');
    expect((await submit(requester, [file.id])).status).toBe(201);

    const res = await requester.get(`/attachments/${file.id}/download`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="proof.png"/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(Buffer.from(res.body).equals(PNG)).toBe(true);

    expect((await agent.get(`/attachments/${file.id}/download`)).status).toBe(200);
    expect(
      await h.prisma.auditEntry.count({
        where: { action: 'ATTACHMENT_DOWNLOADED', targetId: file.id },
      }),
    ).toBe(2);
  });

  it('returns 404 for another user, whether the file is staged or attached', async () => {
    const { body: staged } = await requester.upload(PNG, 'staged.png');
    expect((await otherRequester.get(`/attachments/${staged.id}/download`)).status).toBe(404);
    const { body: attached } = await requester.upload(PNG, 'attached.png');
    await submit(requester, [attached.id]);
    expect((await otherRequester.get(`/attachments/${attached.id}/download`)).status).toBe(404);
    expect((await otherRequester.get('/attachments/not-a-uuid/download')).status).toBe(404);
  });
});
