import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { TicketStatus } from '@isupport/shared';
import { PrismaService, type Tx } from '../../../prisma/prisma.service.js';
import { recordAudit } from '../../audit/audit.writer.js';
import { JobRunner } from '../../jobs/job-runner.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { SettingsService } from '../../settings/settings.service.js';

const DAY = 86_400_000;
const BATCH = 200;

/**
 * FR-035, US4 scenario 3: closes Resolved tickets after `autoCloseResolvedDays`, reminds the requester
 * of a waiting ticket `pendingReminderDaysBefore` days before, and closes it after
 * `autoClosePendingDays`. Periods are exact N × 24 h (R-16). Rows are claimed with FOR UPDATE SKIP
 * LOCKED, and every write re-checks the status, so overlapping runs never act twice.
 */
@Injectable()
export class AutoCloseJob implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly runner: JobRunner,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.runner.register({ name: 'auto-close', everyMs: 15 * 60_000, run: (now) => this.run(now) });
  }

  async run(now: Date): Promise<void> {
    const s = await this.settings.all();
    const resolvedBefore = new Date(now.getTime() - s['ticket.autoCloseResolvedDays'] * DAY);
    const pendingBefore = new Date(now.getTime() - s['ticket.autoClosePendingDays'] * DAY);
    const remindBefore = new Date(
      now.getTime() -
        (s['ticket.autoClosePendingDays'] - s['ticket.pendingReminderDaysBefore']) * DAY,
    );
    await this.drain('RESOLVED', 'resolvedAt', resolvedBefore, (tx, id) =>
      this.close(tx, id, 'RESOLVED', 'AUTO_RESOLVED', now),
    );
    await this.drain('PENDING_USER_RESPONSE', 'pendingSince', pendingBefore, (tx, id) =>
      this.close(tx, id, 'PENDING_USER_RESPONSE', 'AUTO_PENDING', now),
    );
    await this.drain(
      'PENDING_USER_RESPONSE',
      'pendingSince',
      remindBefore,
      async (tx, id) => {
        const { count } = await tx.ticket.updateMany({
          where: { id, status: 'PENDING_USER_RESPONSE', pendingReminderSentAt: null },
          data: { pendingReminderSentAt: now },
        });
        if (count) {
          await this.notifications.emit(tx, [
            {
              type: 'TICKET_PENDING_REMINDER',
              ticketId: id,
              dedupeKey: `reminder:${id}:${now.toISOString()}`,
              actorId: null,
            },
          ]);
        }
      },
      true,
    );
  }

  /** Claims due tickets in batches until none are left; each batch is one transaction. */
  private async drain(
    status: TicketStatus,
    column: 'resolvedAt' | 'pendingSince',
    before: Date,
    act: (tx: Tx, id: string) => Promise<void>,
    unremindedOnly = false,
  ): Promise<void> {
    for (;;) {
      const done = await this.prisma.$transaction(async (tx) => {
        // Column names come from the two literals above, never from input.
        const rows = await tx.$queryRawUnsafe<{ id: string }[]>(
          `SELECT "id" FROM "Ticket"
           WHERE "status" = $1::"TicketStatus" AND "${column}" <= $2
           ${unremindedOnly ? 'AND "pendingReminderSentAt" IS NULL' : ''}
           ORDER BY "${column}" LIMIT ${BATCH} FOR UPDATE SKIP LOCKED`,
          status,
          before,
        );
        for (const r of rows) await act(tx, r.id);
        return rows.length < BATCH;
      });
      if (done) return;
    }
  }

  private async close(
    tx: Tx,
    id: string,
    from: TicketStatus,
    closedBy: 'AUTO_RESOLVED' | 'AUTO_PENDING',
    now: Date,
  ): Promise<void> {
    const { count } = await tx.ticket.updateMany({
      where: { id, status: from },
      data: {
        status: 'CLOSED',
        closedAt: now,
        closedBy,
        pendingSince: null,
        version: { increment: 1 },
      },
    });
    if (!count) return;
    const t = await tx.ticket.findUniqueOrThrow({ where: { id }, select: { officeId: true } });
    await tx.ticketEvent.create({
      data: {
        ticketId: id,
        actorId: null,
        type: 'AUTO_CLOSED',
        fromStatus: from,
        toStatus: 'CLOSED',
        data: { closedBy },
        visibleToRequester: true,
        createdAt: now,
      },
    });
    await recordAudit(tx, {
      actorId: null,
      requestId: 'job:auto-close',
      action: 'TICKET_AUTO_CLOSED',
      targetType: 'Ticket',
      targetId: id,
      officeId: t.officeId,
      after: { status: 'CLOSED', closedBy },
    });
    await this.notifications.emit(tx, [
      { type: 'TICKET_AUTO_CLOSED', ticketId: id, dedupeKey: `autoclose:${id}`, actorId: null },
    ]);
  }
}
