import { Injectable } from '@nestjs/common';
import {
  AGE_BANDS,
  manilaDate,
  myTicketsQuery,
  OPEN_TICKET_STATUSES,
  PRIORITIES,
  shiftDate,
  ticketListQuery,
  type AgentDashboard,
  type Figure,
  type ListQuery,
  type ManagementDashboard,
  type ManagementDashboardQuery,
  type NamedFigure,
  type Priority,
  type RequesterDashboard,
  type TeamLeadDashboard,
  type TriageDashboard,
} from '@isupport/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Actor } from '../../common/security/actor.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TicketListQueryBuilder } from '../tickets/list/ticket-list.query.js';
import { TicketsService } from '../tickets/tickets.service.js';

const ROWS = '10';
const MINUTE = 60_000;

/**
 * Role dashboards (US8, FR-050, W17–W18). Every count goes through the same code as the list it links
 * to (TicketListQueryBuilder, or TicketsService.mine for requesters), given the `listQuery` it returns,
 * so a count always equals that list's total. Scope comes from the builder's visibility (FR-052).
 */
@Injectable()
export class DashboardsService {
  constructor(
    private readonly lists: TicketListQueryBuilder,
    private readonly tickets: TicketsService,
    private readonly prisma: PrismaService,
  ) {}

  async requester(actor: Actor): Promise<RequesterDashboard> {
    const mine = async (listQuery: ListQuery) => {
      const page = await this.tickets.mine(
        actor,
        myTicketsQuery.parse({ ...listQuery, pageSize: ROWS }),
      );
      return { count: page.total, listQuery, items: page.items };
    };
    const year = manilaDate(new Date()).slice(0, 4);
    const [waiting, open, resolved, closed] = await Promise.all([
      mine({ status: 'PENDING_USER_RESPONSE' }),
      mine({ status: 'SUBMITTED,ASSIGNED,IN_PROGRESS,PENDING_USER_RESPONSE' }),
      mine({ status: 'RESOLVED' }),
      mine({ status: 'CLOSED', from: `${year}-01-01`, to: `${year}-12-31` }),
    ]);
    return {
      waiting,
      open,
      resolved,
      closedThisYear: { count: closed.count, listQuery: closed.listQuery },
    };
  }

  async agent(actor: Actor): Promise<AgentDashboard> {
    const me = { preset: 'queue_me' };
    const [assignedToMe, inProgress, waitingOnRequester, resolved, queue] = await Promise.all([
      this.figure(actor, me),
      this.figure(actor, { ...me, status: 'IN_PROGRESS' }),
      this.figure(actor, { ...me, status: 'PENDING_USER_RESPONSE' }),
      this.figure(actor, { ...me, status: 'RESOLVED' }),
      this.rows(actor, { ...me, sort: '-priority' }),
    ]);
    return { assignedToMe, inProgress, waitingOnRequester, resolved, queue };
  }

  async teamLead(actor: Actor): Promise<TeamLeadDashboard> {
    const team = { preset: 'queue_team' };
    const today = manilaDate(new Date());
    const bands: Record<(typeof AGE_BANDS)[number], ListQuery> = {
      today: { from: today, to: today },
      '1-3': { from: shiftDate(today, -3), to: shiftDate(today, -1) },
      '4-7': { from: shiftDate(today, -7), to: shiftDate(today, -4) },
      over7: { to: shiftDate(today, -8) },
    };
    const [teamOpen, unassigned, waitingOnRequester, criticalAndHigh, workload, ageBands, rows] =
      await Promise.all([
        this.figure(actor, team),
        this.figure(actor, { ...team, assignee: 'none' }),
        this.figure(actor, { ...team, status: 'PENDING_USER_RESPONSE' }),
        this.figure(actor, { ...team, priority: 'CRITICAL,HIGH' }),
        this.workload(actor, team),
        Promise.all(
          AGE_BANDS.map(async (band) => ({
            band,
            figure: await this.figure(actor, { ...team, ...bands[band] }),
          })),
        ),
        this.rows(actor, { ...team, assignee: 'none', sort: 'submittedAt' }),
      ]);
    return {
      teamOpen,
      unassigned,
      waitingOnRequester,
      criticalAndHigh,
      workload,
      ageBands,
      unassignedTickets: rows,
    };
  }

  async triage(actor: Actor): Promise<TriageDashboard> {
    const oldestFirst = { preset: 'triage', sort: 'submittedAt' };
    const today = manilaDate(new Date());
    const received = { from: today, to: today };
    const [needsTriage, tickets, receivedToday, bySystem, byCategory] = await Promise.all([
      this.figure(actor, { preset: 'triage' }),
      this.rows(actor, oldestFirst),
      this.figure(actor, received),
      this.named(actor, received, 'systemId'),
      this.named(actor, received, 'categoryId'),
    ]);
    return {
      needsTriage,
      oldestWaiting: { submittedAt: tickets[0]?.submittedAt ?? null, listQuery: oldestFirst },
      receivedToday,
      bySystem,
      byCategory,
      tickets,
    };
  }

  async management(actor: Actor, q: ManagementDashboardQuery): Promise<ManagementDashboard> {
    const { from, to } = periodDates(q.period, manilaDate(new Date()));
    const base: ListQuery = { from, to, ...(q.officeId && { officeId: String(q.officeId) }) };
    const where = await this.lists.where(actor, ticketListQuery.parse(base));
    // shortcut: medians and weekly buckets are computed in memory from the period's tickets (a year is
    // ~15k rows); move to percentile_cont and date_trunc in SQL if volumes grow past that.
    const [submitted, closed, stillOpen, timings, topSystems, topCategories] = await Promise.all([
      this.figure(actor, base),
      this.figure(actor, { ...base, status: 'CLOSED' }),
      this.figure(actor, { ...base, status: OPEN_TICKET_STATUSES.join(',') }),
      this.prisma.ticket.findMany({
        where,
        select: { submittedAt: true, firstResponseAt: true, resolvedAt: true },
      }),
      this.named(actor, base, 'systemId', 8),
      this.named(actor, base, 'categoryId', 8),
    ]);
    const perDay = new Map<string, number>();
    for (const t of timings) {
      const day = manilaDate(t.submittedAt);
      perDay.set(day, (perDay.get(day) ?? 0) + 1);
    }
    const perWeek = weeks(from, to).map((w) => {
      let count = 0;
      for (let d = w.from; d <= w.to; d = shiftDate(d, 1)) count += perDay.get(d) ?? 0;
      return { ...w, figure: { count, listQuery: { ...base, ...w } } };
    });
    const minutes = (end: 'firstResponseAt' | 'resolvedAt') =>
      median(
        timings.flatMap((t) =>
          t[end] ? [(t[end].getTime() - t.submittedAt.getTime()) / MINUTE] : [],
        ),
      );
    return {
      period: { from, to },
      submitted,
      closed,
      stillOpen,
      medianFirstResponse: { minutes: minutes('firstResponseAt'), listQuery: base },
      medianResolution: { minutes: minutes('resolvedAt'), listQuery: base },
      perWeek,
      topSystems,
      topCategories,
    };
  }

  private async figure(actor: Actor, listQuery: ListQuery): Promise<Figure> {
    return { count: await this.lists.count(actor, ticketListQuery.parse(listQuery)), listQuery };
  }

  private async rows(actor: Actor, listQuery: ListQuery) {
    const page = await this.lists.list(
      actor,
      ticketListQuery.parse({ ...listQuery, pageSize: ROWS }),
    );
    return page.items;
  }

  /** Open team tickets per assignee (and per priority), each linking to that person's slice. */
  private async workload(actor: Actor, team: ListQuery): Promise<TeamLeadDashboard['workload']> {
    const where = await this.lists.where(actor, ticketListQuery.parse(team));
    const groups = await this.prisma.ticket.groupBy({
      by: ['assigneeId', 'priority'],
      where,
      _count: { _all: true },
    });
    const ids = [...new Set(groups.flatMap((g) => (g.assigneeId ? [g.assigneeId] : [])))];
    const people = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, firstName: true, lastName: true, rankOrPosition: true },
    });
    const rows = [...ids, null].map((id) => {
      const mine = groups.filter((g) => g.assigneeId === id);
      const slice = { ...team, assignee: id ?? 'none' };
      const p = people.find((x) => x.id === id);
      const byPriority: Partial<Record<Priority, Figure>> = {};
      for (const priority of PRIORITIES) {
        const g = mine.find((x) => x.priority === priority);
        if (g) byPriority[priority] = { count: g._count._all, listQuery: { ...slice, priority } };
      }
      return {
        assignee: p ? { id: p.id, name: `${p.rankOrPosition} ${p.firstName} ${p.lastName}` } : null,
        total: { count: mine.reduce((n, g) => n + g._count._all, 0), listQuery: slice },
        byPriority,
      };
    });
    return rows.filter((r) => r.total.count > 0).sort((a, b) => b.total.count - a.total.count);
  }

  /** Counts per system or category, biggest first, each linking to its slice of `base`. */
  private async named(
    actor: Actor,
    base: ListQuery,
    field: 'systemId' | 'categoryId',
    take?: number,
  ): Promise<NamedFigure[]> {
    // Tickets with no system cannot be linked to a system slice; category is always set.
    const where: Prisma.TicketWhereInput = {
      AND: [
        await this.lists.where(actor, ticketListQuery.parse(base)),
        field === 'systemId' ? { systemId: { not: null } } : {},
      ],
    };
    const groups = await this.prisma.ticket.groupBy({
      by: [field],
      where,
      _count: { _all: true },
      orderBy: { _count: { [field]: 'desc' } },
      ...(take && { take }),
    });
    const ids = groups.map((g) => g[field]!);
    const names =
      field === 'systemId'
        ? await this.prisma.informationSystem.findMany({
            where: { id: { in: ids } },
            select: { id: true, name: true },
          })
        : await this.prisma.category.findMany({
            where: { id: { in: ids } },
            select: { id: true, name: true },
          });
    return groups.map((g) => ({
      name: names.find((n) => n.id === g[field])?.name ?? '',
      figure: { count: g._count._all, listQuery: { ...base, [field]: String(g[field]) } },
    }));
  }
}

const monthStart = (y: number, m: number) =>
  new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);

/** A period's first and last Manila calendar dates. */
export function periodDates(
  period: ManagementDashboardQuery['period'],
  today: string,
): { from: string; to: string } {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const span = (startMonth: number, months: number) => ({
    from: monthStart(y, startMonth),
    to: shiftDate(monthStart(y, startMonth + months), -1),
  });
  if (period === 'last_month') return span(m - 1, 1);
  if (period === 'this_quarter') return span(Math.floor((m - 1) / 3) * 3 + 1, 3);
  if (period === 'this_year') return span(1, 12);
  return span(m, 1);
}

/** Monday-to-Sunday weeks covering `from`..`to`, clipped to the period. */
export function weeks(from: string, to: string): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (let start = from; start <= to;) {
    const dow = new Date(`${start}T00:00:00Z`).getUTCDay();
    const sunday = shiftDate(start, (7 - dow) % 7);
    const end = sunday < to ? sunday : to;
    out.push({ from: start, to: end });
    start = shiftDate(end, 1);
  }
  return out;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2);
}
