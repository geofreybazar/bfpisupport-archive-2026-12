import { Injectable } from '@nestjs/common';
import {
  manilaDayStart,
  OPEN_TICKET_STATUSES,
  REFERENCE_PATTERN,
  type TicketListQuery,
  type TicketSummaryStaff,
} from '@isupport/shared';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { Actor } from '../../../common/security/actor.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { ticketVisibilityWhere } from '../domain/ticket-visibility.js';

// shortcut: full-text matches are capped at the newest 1,000 before filters and paging; move the
// search into one SQL query with the filters if users need deeper results.
const SEARCH_CAP = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const person = {
  select: { id: true, firstName: true, lastName: true, rankOrPosition: true },
} as const;
const rowSelect = {
  referenceNumber: true,
  subject: true,
  status: true,
  priority: true,
  requesterUrgency: true,
  categoryNameSnapshot: true,
  systemNameSnapshot: true,
  team: { select: { id: true, name: true } },
  assignee: person,
  requester: person,
  office: { select: { name: true } },
  needsTriage: true,
  needsReassignment: true,
  submittedAt: true,
  updatedAt: true,
  version: true,
} as const;
type Row = Prisma.TicketGetPayload<{ select: typeof rowSelect }>;

const name = (p: { rankOrPosition: string; firstName: string; lastName: string }) =>
  `${p.rankOrPosition} ${p.firstName} ${p.lastName}`;

/**
 * The one ticket list: visibility AND preset AND filters AND search (FR-020, FR-052, R-15). Work
 * queue, triage, all tickets and (later) dashboard figures all build their `where` here.
 */
@Injectable()
export class TicketListQueryBuilder {
  constructor(private readonly prisma: PrismaService) {}

  async where(actor: Actor, q: TicketListQuery): Promise<Prisma.TicketWhereInput> {
    const and: Prisma.TicketWhereInput[] = [
      ticketVisibilityWhere(actor) as Prisma.TicketWhereInput,
    ];
    const open = { status: { in: [...OPEN_TICKET_STATUSES] } };
    if (q.preset === 'queue_me') and.push({ assigneeId: actor.userId }, open);
    if (q.preset === 'queue_team') and.push({ teamId: { in: actor.teamIds } }, open);
    if (q.preset === 'triage') and.push({ needsTriage: true }, open);

    if (q.status?.length) and.push({ status: { in: q.status } });
    if (q.priority?.length) and.push({ priority: { in: q.priority } });
    if (q.teamId) and.push({ teamId: q.teamId });
    if (q.systemId) and.push({ systemId: q.systemId });
    if (q.categoryId) and.push({ categoryId: q.categoryId });
    // The office and everything under it (a region includes its stations).
    if (q.officeId) and.push({ office: { path: { contains: `/${q.officeId}/` } } });
    if (q.assignee) and.push({ assigneeId: q.assignee === 'none' ? null : q.assignee });
    if (q.needsReassignment !== undefined) and.push({ needsReassignment: q.needsReassignment });
    if (q.from) and.push({ submittedAt: { gte: manilaDayStart(q.from) } });
    if (q.to) and.push({ submittedAt: { lt: new Date(manilaDayStart(q.to).getTime() + DAY_MS) } });

    if (q.q) {
      const ref = q.q.toUpperCase();
      if (REFERENCE_PATTERN.test(ref)) and.push({ referenceNumber: ref });
      else and.push({ id: { in: await this.search(q.q) } });
    }
    return { AND: and };
  }

  /** Words in the subject or description, via the GIN-indexed tsvector; parameterised. */
  private async search(text: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Ticket"
      WHERE "searchVector" @@ plainto_tsquery('simple', ${text})
      ORDER BY "submittedAt" DESC
      LIMIT ${SEARCH_CAP}`;
    return rows.map((r) => r.id);
  }

  async count(actor: Actor, q: TicketListQuery): Promise<number> {
    return this.prisma.ticket.count({ where: await this.where(actor, q) });
  }

  async list(actor: Actor, q: TicketListQuery) {
    const where = await this.where(actor, q);
    const { field, direction } = q.sort;
    const orderBy: Prisma.TicketOrderByWithRelationInput[] = [
      field === 'priority'
        ? { priority: { sort: direction, nulls: 'last' } }
        : { [field]: direction },
      { submittedAt: 'desc' },
    ];
    // Page and total in parallel on separate pooled connections, not one transaction (NFR-003).
    const [items, total] = await Promise.all([
      this.prisma.ticket.findMany({
        where,
        select: rowSelect,
        orderBy,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.ticket.count({ where }),
    ]);
    return { items: items.map(toStaffSummary), page: q.page, pageSize: q.pageSize, total };
  }
}

function toStaffSummary(t: Row): TicketSummaryStaff {
  return {
    referenceNumber: t.referenceNumber,
    subject: t.subject,
    status: t.status,
    priority: t.priority,
    requesterUrgency: t.requesterUrgency,
    category: { name: t.categoryNameSnapshot },
    system: t.systemNameSnapshot ? { name: t.systemNameSnapshot } : null,
    team: t.team,
    assignee: t.assignee ? { id: t.assignee.id, name: name(t.assignee) } : null,
    requester: { name: name(t.requester) },
    office: { name: t.office.name },
    needsTriage: t.needsTriage,
    needsReassignment: t.needsReassignment,
    submittedAt: t.submittedAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    version: t.version,
  };
}
