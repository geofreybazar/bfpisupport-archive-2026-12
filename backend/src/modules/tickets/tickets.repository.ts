import { Injectable } from '@nestjs/common';
import type { MyTicketsQuery } from '@isupport/shared';
import { manilaDayStart, REFERENCE_PATTERN } from '@isupport/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, type Tx } from '../../prisma/prisma.service.js';
import {
  summarySelect,
  ticketDetailInclude,
  timelineEventSelect,
  timelineMessageInclude,
} from './domain/ticket-projections.js';

const IDEMPOTENCY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class TicketsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findDetail(referenceNumber: string, db: Tx | PrismaService = this.prisma) {
    return db.ticket.findUnique({
      where: { referenceNumber },
      include: ticketDetailInclude,
    });
  }

  /** My tickets, newest first; `q` is an exact reference or words in the subject or description. */
  async listMine(requesterId: string, q: MyTicketsQuery) {
    const where: Prisma.TicketWhereInput = {
      requesterId,
      ...(q.status?.length && { status: { in: q.status } }),
      ...((q.from || q.to) && {
        submittedAt: {
          ...(q.from && { gte: manilaDayStart(q.from) }),
          ...(q.to && { lt: new Date(manilaDayStart(q.to).getTime() + 86_400_000) }),
        },
      }),
    };
    if (q.q && REFERENCE_PATTERN.test(q.q.toUpperCase())) {
      where.referenceNumber = q.q.toUpperCase();
    } else if (q.q) {
      // shortcut: substring match over my own tickets (a few hundred at most); staff lists use the
      // GIN full-text index through TicketListQueryBuilder (T099).
      where.OR = [
        { subject: { contains: q.q, mode: 'insensitive' } },
        { description: { contains: q.q, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.ticket.findMany({
        where,
        select: summarySelect,
        orderBy: { submittedAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.ticket.count({ where }),
    ]);
    return { items, total };
  }

  timeline(ticketId: string) {
    return Promise.all([
      this.prisma.ticketEvent.findMany({
        where: { ticketId },
        select: timelineEventSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.message.findMany({
        where: { ticketId },
        include: timelineMessageInclude,
        orderBy: { createdAt: 'asc' },
      }),
    ]);
  }

  /** Submissions in the last hour and the oldest of them, for the FR-010 limit. */
  async recentSubmissions(requesterId: string, since: Date) {
    const rows = await this.prisma.ticket.findMany({
      where: { requesterId, submittedAt: { gt: since } },
      select: { submittedAt: true },
      orderBy: { submittedAt: 'asc' },
    });
    return rows.map((r) => r.submittedAt);
  }

  /** The ticket an earlier request with this key created, if still within 24 hours. */
  async findIdempotent(userId: string, key: string) {
    const row = await this.prisma.ticketIdempotencyKey.findUnique({
      where: { userId_key: { userId, key } },
    });
    if (!row || row.createdAt.getTime() < Date.now() - IDEMPOTENCY_MS) return null;
    return this.prisma.ticket.findUnique({
      where: { id: row.ticketId },
      select: {
        referenceNumber: true,
        status: true,
        needsTriage: true,
        team: { select: { name: true } },
      },
    });
  }

  /** Records the key in the submission transaction; an expired row for the same key is replaced. */
  async saveIdempotencyKey(tx: Tx, userId: string, key: string, ticketId: string) {
    await tx.ticketIdempotencyKey.deleteMany({
      where: { userId, key, createdAt: { lt: new Date(Date.now() - IDEMPOTENCY_MS) } },
    });
    await tx.ticketIdempotencyKey.create({ data: { userId, key, ticketId } });
  }
}
