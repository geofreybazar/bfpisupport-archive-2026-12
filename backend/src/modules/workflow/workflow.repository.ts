import { Injectable } from '@nestjs/common';
import type { TicketEventType, TicketStatus } from '@isupport/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Tx } from '../../prisma/prisma.service.js';

export interface EventInput {
  ticketId: string;
  actorId: string | null;
  type: TicketEventType;
  fromStatus?: TicketStatus | null;
  toStatus?: TicketStatus | null;
  data?: Record<string, unknown>;
  visibleToRequester: boolean;
}

// Optimistic locking and the ticket history writer (R-13, FR-008).
@Injectable()
export class WorkflowRepository {
  /**
   * `UPDATE … WHERE id AND version`, bumping the version. Returns false when someone else changed the
   * ticket first, so the caller reports 409 TICKET_CHANGED instead of overwriting their change.
   */
  async guardedUpdate(
    tx: Tx,
    id: string,
    expectedVersion: number,
    data: Prisma.TicketUncheckedUpdateManyInput,
  ): Promise<boolean> {
    const { count } = await tx.ticket.updateMany({
      where: { id, version: expectedVersion },
      data: { ...data, version: { increment: 1 } },
    });
    return count === 1;
  }

  async writeEvents(tx: Tx, events: EventInput[]): Promise<void> {
    if (!events.length) return;
    // Distinct, increasing timestamps keep the order of events written in one action.
    const now = Date.now();
    await tx.ticketEvent.createMany({
      data: events.map((e, i) => ({
        ...e,
        data: (e.data ?? {}) as Prisma.InputJsonValue,
        createdAt: new Date(now + i),
      })),
    });
  }
}
