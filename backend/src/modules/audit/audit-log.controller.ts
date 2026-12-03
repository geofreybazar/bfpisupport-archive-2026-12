import { Controller, Get, Query } from '@nestjs/common';
import { auditQuery, MANILA_OFFSET_MS, REFERENCE_PATTERN, type AuditQuery } from '@isupport/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { CurrentUser, RequirePermission } from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const DAY = 86_400_000;
/** Manila calendar day → its first UTC instant (R-16). */
const manilaDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - MANILA_OFFSET_MS);

/**
 * The audit log (S14, FR-060, US7). Read only: this module has no route that writes or deletes, and
 * the table refuses UPDATE and DELETE (R-17). Scope: entries whose office is in the viewer's subtree;
 * Bureau-wide entries (no office) only for NHQ-level viewers (PO decision 2026-12-03).
 */
@RequirePermission('audit.read')
@Controller('audit')
export class AuditLogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async search(@CurrentUser() actor: Actor, @Query({ schema: auditQuery }) q: AuditQuery) {
    const offices = await this.prisma.office.findMany({
      where: { path: { startsWith: actor.officePath } },
      select: { id: true },
    });
    const nhqLevel = actor.officePath.split('/').filter(Boolean).length === 1;
    const and: Prisma.AuditEntryWhereInput[] = [
      { occurredAt: { gte: manilaDay(q.from), lt: new Date(manilaDay(q.to).getTime() + DAY) } },
      {
        OR: [
          { officeId: { in: offices.map((o) => o.id) } },
          ...(nhqLevel ? [{ officeId: null }] : []),
        ],
      },
    ];
    if (q.action?.length) and.push({ action: { in: q.action } });
    if (q.targetType) and.push({ targetType: q.targetType });
    if (q.targetId) {
      // A ticket reference is friendlier than its id: resolve it.
      const ref = q.targetId.toUpperCase();
      const ticket = REFERENCE_PATTERN.test(ref)
        ? await this.prisma.ticket.findUnique({
            where: { referenceNumber: ref },
            select: { id: true },
          })
        : null;
      and.push({ targetId: ticket?.id ?? q.targetId });
    }
    if (q.actor) {
      const people = await this.prisma.user.findMany({
        where: {
          OR: [
            { email: { contains: q.actor, mode: 'insensitive' } },
            { firstName: { contains: q.actor, mode: 'insensitive' } },
            { lastName: { contains: q.actor, mode: 'insensitive' } },
          ],
        },
        select: { id: true },
        take: 100,
      });
      and.push({ actorId: { in: people.map((p) => p.id) } });
    }
    const where = { AND: and };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditEntry.findMany({
        where,
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.auditEntry.count({ where }),
    ]);
    // Names for the people and ticket references on this page only.
    const actorIds = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))];
    const ticketIds = [
      ...new Set(rows.filter((r) => r.targetType === 'Ticket').map((r) => r.targetId)),
    ];
    const [people, tickets] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          rankOrPosition: true,
          office: { select: { name: true } },
        },
      }),
      this.prisma.ticket.findMany({
        where: { id: { in: ticketIds } },
        select: { id: true, referenceNumber: true },
      }),
    ]);
    const person = new Map(people.map((p) => [p.id, p]));
    const refs = new Map(tickets.map((t) => [t.id, t.referenceNumber]));
    return {
      items: rows.map((r) => {
        const p = r.actorId ? person.get(r.actorId) : undefined;
        return {
          id: String(r.id),
          occurredAt: r.occurredAt.toISOString(),
          action: r.action,
          actor: p
            ? {
                id: p.id,
                name: `${p.rankOrPosition} ${p.firstName} ${p.lastName}`,
                email: p.email,
                office: p.office.name,
              }
            : null,
          // Unknown-user sign-ins: only the start of the hash, never an address (R-17).
          actorEmailHash: r.actorEmailHash ? `${r.actorEmailHash.slice(0, 8)}…` : null,
          targetType: r.targetType,
          targetId: r.targetId,
          targetLabel: refs.get(r.targetId) ?? null,
          before: r.before,
          after: r.after,
          ipAddress: r.ipAddress,
          requestId: r.requestId,
        };
      }),
      page: q.page,
      pageSize: q.pageSize,
      total,
    };
  }
}
