import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { NotificationType } from '@isupport/shared';
import { logger } from '../../../common/logging/logger.js';
import { env } from '../../../config/env.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { JobRunner } from '../../jobs/job-runner.js';
import { MailTransport } from './mail-transport.js';
import { renderEmail, type EmailPayload } from './render.js';

const MIN = 60_000;
/** Retry after 1, 5, 15 and 60 minutes, then every 6 hours, for up to 24 hours (R-12). */
export const BACKOFF_MS = [1 * MIN, 5 * MIN, 15 * MIN, 60 * MIN, 360 * MIN];
const RETRY_WINDOW_MS = 24 * 60 * MIN;
/** Older than this, a notice is stale and is dropped rather than sent (edge case: backlog). */
const STALE_MS = 72 * 60 * MIN;
/** At most this many emails per run (every 30 s), so a backlog cannot flood the relay. */
const PER_RUN = 60;
/** A row claimed for sending is retried after this lease if the process dies mid-send. */
const LEASE_MS = 10 * MIN;

/** Sends outbox emails (FR-043, R-12): claimed with SKIP LOCKED, retried with backoff, expired when stale. */
@Injectable()
export class OutboxWorker implements OnModuleInit {
  private nudged: NodeJS.Timeout | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly transport: MailTransport,
    private readonly runner: JobRunner,
  ) {}

  onModuleInit(): void {
    this.runner.register({ name: 'email-outbox', everyMs: 30_000, run: (now) => this.run(now) });
  }

  /** Called after a change queues mail: send soon rather than waiting for the next 30 s tick. */
  nudge(): void {
    if (env().NODE_ENV === 'test' || process.env['JOBS_DISABLED'] === '1' || this.nudged) return;
    this.nudged = setTimeout(() => {
      this.nudged = undefined;
      this.runner
        .run('email-outbox')
        .catch((error: unknown) => logger.error('outbox nudge failed', { error }));
    }, 1_000);
    this.nudged.unref();
  }

  async run(now: Date): Promise<void> {
    await this.expire(now);
    // Claim a batch: lease it by moving nextAttemptAt forward, so a crash mid-send retries later.
    const claimed = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "EmailOutbox"
        WHERE "status" IN ('PENDING', 'FAILED', 'SENDING') AND "nextAttemptAt" <= ${now}
        ORDER BY "nextAttemptAt" LIMIT ${PER_RUN} FOR UPDATE SKIP LOCKED`;
      if (!rows.length) return [];
      await tx.emailOutbox.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { status: 'SENDING', nextAttemptAt: new Date(now.getTime() + LEASE_MS) },
      });
      return tx.emailOutbox.findMany({
        where: { id: { in: rows.map((r) => r.id) } },
        include: { notification: false },
      });
    });
    for (const row of claimed) {
      const user = await this.prisma.user.findUnique({
        where: { id: row.toUserId },
        select: { email: true, status: true },
      });
      if (!user || user.status !== 'ACTIVE') {
        await this.prisma.emailOutbox.update({
          where: { id: row.id },
          data: { status: 'EXPIRED' },
        });
        continue;
      }
      try {
        await this.transport.send({
          to: user.email,
          ...renderEmail(row.type as NotificationType, row.payload as unknown as EmailPayload),
        });
        await this.prisma.emailOutbox.update({
          where: { id: row.id },
          data: { status: 'SENT', sentAt: new Date(), lastError: null },
        });
      } catch (error) {
        const attempts = row.attempts + 1;
        const next = new Date(
          now.getTime() + BACKOFF_MS[Math.min(attempts, BACKOFF_MS.length) - 1]!,
        );
        const giveUp = next.getTime() > row.createdAt.getTime() + RETRY_WINDOW_MS;
        await this.prisma.emailOutbox.update({
          where: { id: row.id },
          data: {
            attempts,
            status: giveUp ? 'EXPIRED' : 'FAILED',
            nextAttemptAt: next,
            // The error class and code only: messages can echo addresses (no PII in the table).
            lastError: errorSummary(error),
          },
        });
      }
    }
  }

  /** Drops mail that no longer helps: older than 72 hours, or about a ticket that closed since. */
  private async expire(now: Date): Promise<void> {
    await this.prisma.emailOutbox.updateMany({
      where: {
        status: { in: ['PENDING', 'FAILED'] },
        createdAt: { lt: new Date(now.getTime() - STALE_MS) },
      },
      data: { status: 'EXPIRED' },
    });
    await this.prisma.$executeRaw`
      UPDATE "EmailOutbox" o SET "status" = 'EXPIRED'
      FROM "Ticket" t
      WHERE o."ticketId" = t."id" AND o."status" IN ('PENDING', 'FAILED')
        AND t."status" = 'CLOSED' AND o."createdAt" < t."closedAt"`;
  }
}

function errorSummary(error: unknown): string {
  if (!(error instanceof Error)) return 'Error';
  const code = (error as { code?: unknown }).code;
  return `${error.name}${typeof code === 'string' ? `: ${code}` : ''}`.slice(0, 300);
}
