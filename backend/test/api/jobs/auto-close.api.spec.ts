import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JobRunner, lockKey } from '../../../src/modules/jobs/job-runner.js';
import { SettingsService } from '../../../src/modules/settings/settings.service.js';
import { AutoCloseJob } from '../../../src/modules/workflow/jobs/auto-close.job.js';
import {
  createCatalog,
  createOffice,
  createUser,
  signInAs,
  startHarness,
  type Client,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let requester: Client;
let catalog: Awaited<ReturnType<typeof createCatalog>>;
const DAY = 86_400_000;
// Defaults: resolved close after 7 days, pending after 14, reminder 2 days before.

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma, undefined, 'NHQ');
  catalog = await createCatalog(h.prisma, nhq.id, null);
  requester = await signInAs(h, (await createUser(h.prisma, nhq.id)).email);
  await h.prisma.setting.create({
    data: { key: 'ticket.submissionRateLimitPerHour', value: 1000 },
  });
  h.app.get(SettingsService).invalidate();
});
afterAll(() => h.app.close());

async function ticket(data: { status: 'RESOLVED' | 'PENDING_USER_RESPONSE'; at: Date }) {
  const ref = (
    await requester.post('/tickets', {
      categoryId: catalog.category.id,
      systemId: null,
      subject: 'Monitor flickers',
      description: 'The monitor flickers every few seconds since Monday.',
      attachmentIds: [],
    })
  ).body.referenceNumber as string;
  await h.prisma.ticket.update({
    where: { referenceNumber: ref },
    data:
      data.status === 'RESOLVED'
        ? { status: 'RESOLVED', resolvedAt: data.at }
        : { status: 'PENDING_USER_RESPONSE', pendingSince: data.at },
  });
  return ref;
}
const row = (ref: string) =>
  h.prisma.ticket.findUniqueOrThrow({
    where: { referenceNumber: ref },
    include: { events: { where: { type: 'AUTO_CLOSED' } } },
  });

describe('auto-close job (FR-035, US4 scenario 3, R-16)', () => {
  it('closes Resolved tickets exactly N × 24 h after resolution, once', async () => {
    const now = new Date();
    const due = await ticket({ status: 'RESOLVED', at: new Date(now.getTime() - 7 * DAY) });
    const early = await ticket({
      status: 'RESOLVED',
      at: new Date(now.getTime() - 7 * DAY + 60_000),
    });
    const runner = h.app.get(JobRunner);
    expect(await runner.run('auto-close', now)).toBe(true);
    expect(await runner.run('auto-close', now)).toBe(true);

    const closed = await row(due);
    expect(closed).toMatchObject({ status: 'CLOSED', closedBy: 'AUTO_RESOLVED' });
    expect(closed.closedAt).toEqual(now);
    expect(closed.events).toHaveLength(1);
    expect(closed.events[0]).toMatchObject({
      actorId: null,
      fromStatus: 'RESOLVED',
      visibleToRequester: true,
    });
    expect((await row(early)).status).toBe('RESOLVED');
    expect(
      await h.prisma.auditEntry.count({
        where: { action: 'TICKET_AUTO_CLOSED', targetId: closed.id },
      }),
    ).toBe(1);
  });

  it('reminds once, 2 days before, then closes a Pending ticket after 14 days', async () => {
    const start = new Date();
    const ref = await ticket({ status: 'PENDING_USER_RESPONSE', at: start });
    const runner = h.app.get(JobRunner);

    await runner.run('auto-close', new Date(start.getTime() + 12 * DAY - 60_000));
    expect((await row(ref)).pendingReminderSentAt).toBeNull();

    const remindAt = new Date(start.getTime() + 12 * DAY);
    await runner.run('auto-close', remindAt);
    await runner.run('auto-close', new Date(remindAt.getTime() + 3_600_000));
    expect((await row(ref)).pendingReminderSentAt).toEqual(remindAt);

    await runner.run('auto-close', new Date(start.getTime() + 14 * DAY));
    const closed = await row(ref);
    expect(closed).toMatchObject({
      status: 'CLOSED',
      closedBy: 'AUTO_PENDING',
      pendingSince: null,
    });
    expect(closed.events).toHaveLength(1);
  });

  it('never closes a ticket twice when two runners race (SKIP LOCKED)', async () => {
    const now = new Date();
    const refs = await Promise.all(
      Array.from({ length: 6 }, () =>
        ticket({ status: 'RESOLVED', at: new Date(now.getTime() - 8 * DAY) }),
      ),
    );
    const job = h.app.get(AutoCloseJob);
    // Bypass the advisory lock on purpose: the row locks alone must keep the work exclusive.
    await Promise.all([job.run(now), job.run(now)]);
    for (const ref of refs) expect((await row(ref)).events).toHaveLength(1);
  });

  it('skips when another runner holds the job lock', async () => {
    const runner = h.app.get(JobRunner);
    await h.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey('auto-close')})`;
      expect(await runner.run('auto-close')).toBe(false);
    });
    expect(await runner.run('auto-close')).toBe(true);
  });
});
