import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createCatalog,
  createOffice,
  createTeam,
  createUser,
  PNG,
  signInAs,
  startHarness,
  type Client,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let requester: Client;
let agent: Client;
let lead: Client;
let otherLead: Client;
let admin: Client;
let catalog: Awaited<ReturnType<typeof createCatalog>>;

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma, undefined, 'NHQ');
  const a = await createUser(h.prisma, nhq.id, ['SUPPORT_AGENT']);
  const l = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
  const l2 = await createUser(h.prisma, nhq.id, ['TEAM_LEAD']);
  const team = await createTeam(h.prisma, nhq.id, [a.id, l.id]);
  await h.prisma.supportTeam.update({ where: { id: team.id }, data: { leadUserId: l.id } });
  const team2 = await createTeam(h.prisma, nhq.id, [l2.id]);
  await h.prisma.supportTeam.update({ where: { id: team2.id }, data: { leadUserId: l2.id } });
  catalog = await createCatalog(h.prisma, nhq.id, team.id);
  requester = await signInAs(h, (await createUser(h.prisma, nhq.id)).email);
  agent = await signInAs(h, a.email);
  lead = await signInAs(h, l.email);
  otherLead = await signInAs(h, l2.email);
  admin = await signInAs(h, (await createUser(h.prisma, nhq.id, ['ADMINISTRATOR'])).email);
});
afterAll(() => h.app.close());

const SECRET = 'my password is Hunter2-Hunter2';

async function ticketWithSecrets() {
  const file = (await requester.upload(PNG, 'id-card.png')).body.id as string;
  const ref = (
    await requester.post('/tickets', {
      categoryId: catalog.category.id,
      systemId: catalog.system.id,
      subject: 'Cannot log in to payroll',
      description: `I cannot log in; ${SECRET}.`,
      attachmentIds: [file],
    })
  ).body.referenceNumber as string;
  const msg = await requester.post(`/tickets/${ref}/messages`, {
    kind: 'PUBLIC_REPLY',
    body: `Also, ${SECRET}`,
    attachmentIds: [],
  });
  return { ref, file, messageId: msg.body.id as string };
}

const redact = (c: Client, ref: string, body: object) => c.post(`/tickets/${ref}/redactions`, body);

describe('redaction (FR-034, R-18, PO-4)', () => {
  it('lets the own-team lead remove the description, a message and a file, leaving only a trace', async () => {
    const { ref, file, messageId } = await ticketWithSecrets();
    const stored = await h.prisma.attachment.findUniqueOrThrow({ where: { id: file } });

    for (const body of [
      { target: 'description', reason: 'Contains a password' },
      { target: 'message', targetId: messageId, reason: 'Contains a password' },
      { target: 'attachment', targetId: file, reason: 'Photo of an ID card' },
    ]) {
      expect((await redact(lead, ref, body)).status).toBe(200);
    }

    const t = await h.prisma.ticket.findUniqueOrThrow({
      where: { referenceNumber: ref },
      include: { messages: true, events: { where: { type: 'REDACTED' } } },
    });
    expect(t.description).toMatch(/^\[Redacted by support on /);
    expect(t.messages[0]!.body).toMatch(/^\[Redacted by support on /);
    expect(t.messages[0]!.redactedAt).not.toBeNull();
    expect(t.events).toHaveLength(3);
    expect((await requester.get(`/attachments/${file}/download`)).status).toBe(404);
    expect(
      (await h.prisma.attachment.findUniqueOrThrow({ where: { id: file } })).redactedAt,
    ).not.toBeNull();
    await expect(
      import('node:fs/promises').then((fs) =>
        fs.access(
          `${process.env['UPLOAD_DIR']}/${stored.storageKey.slice(0, 2)}/${stored.storageKey}`,
        ),
      ),
    ).rejects.toThrow();

    // The trace says that and why, never what (R-18).
    const audit = await h.prisma.auditEntry.findMany({
      where: { action: 'CONTENT_REDACTED', targetId: t.id },
    });
    expect(audit).toHaveLength(3);
    const everything = JSON.stringify([
      audit.map((a) => [a.before, a.after]),
      t.events.map((e) => e.data),
      (await requester.get(`/tickets/${ref}`)).body,
    ]);
    expect(everything).not.toContain('Hunter2');
    expect(
      (await requester.get(`/tickets/${ref}/timeline`)).body.items.some(
        (i: { eventType?: string }) => i.eventType === 'REDACTED',
      ),
    ).toBe(true);
  });

  it('lets an administrator redact on a closed ticket', async () => {
    const { ref } = await ticketWithSecrets();
    await h.prisma.ticket.update({ where: { referenceNumber: ref }, data: { status: 'CLOSED' } });
    expect(
      (await redact(admin, ref, { target: 'description', reason: 'Personal data' })).status,
    ).toBe(200);
  });

  it("denies an agent and the requester (403); another team's lead cannot even see it (404)", async () => {
    const { ref } = await ticketWithSecrets();
    const body = { target: 'description', reason: 'x' };
    expect((await redact(agent, ref, body)).status).toBe(403);
    expect((await redact(otherLead, ref, body)).status).toBe(404);
    expect((await redact(requester, ref, body)).status).toBe(403);
    expect(
      (await h.prisma.ticket.findUniqueOrThrow({ where: { referenceNumber: ref } })).description,
    ).toContain('Hunter2');
  });

  it('refuses a message or file from another ticket', async () => {
    const a = await ticketWithSecrets();
    const b = await ticketWithSecrets();
    const res = await redact(lead, a.ref, {
      target: 'message',
      targetId: b.messageId,
      reason: 'x',
    });
    expect(res.status).toBe(404);
  });
});
