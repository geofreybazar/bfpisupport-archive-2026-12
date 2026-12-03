import { Injectable } from '@nestjs/common';
import { PRIORITIES, type Priority } from '@isupport/shared';
import type {
  AssignInput,
  AwaitRequesterInput,
  EscalateInput,
  ReassignInput,
  ResolveInput,
  ReopenInput,
  BulkAssignInput,
  BulkRejectInput,
  BulkResult,
  LinkInput,
  ReclassifyInput,
  RejectInput,
  SetPriorityInput,
} from '@isupport/shared';
import { Prisma } from '../../generated/prisma/client.js';
import type { AuditAction } from '../../generated/prisma/enums.js';
import { ApiError, invalidField, notFound } from '../../common/errors/api-error.js';
import type { Actor } from '../../common/security/actor.js';
import type { AuditContext } from '../../common/security/audit-context.js';
import { PrismaService, type Tx } from '../../prisma/prisma.service.js';
import { recordAudit } from '../audit/audit.writer.js';
import { NotificationsService, type TicketNotice } from '../notifications/notifications.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { toStaffDetail } from '../tickets/domain/ticket-projections.js';
import { canSeeTicket } from '../tickets/domain/ticket-visibility.js';
import { TicketsRepository } from '../tickets/tickets.repository.js';
import { actorRelations, assertTransition, type Action } from './domain/transitions.js';
import { WorkflowRepository, type EventInput } from './workflow.repository.js';

type Ticket = NonNullable<Awaited<ReturnType<TicketsRepository['findDetail']>>>;

interface Change {
  data: Prisma.TicketUncheckedUpdateManyInput;
  events: Omit<EventInput, 'ticketId' | 'actorId'>[];
  audit: AuditAction;
  after: Record<string, unknown>;
  /** Extra writes in the same transaction (links, events on other tickets). */
  also?: (tx: Tx) => Promise<void>;
  /** Notifications to emit after the change (contracts/notification-events.md). */
  notify?: Omit<TicketNotice, 'ticketId' | 'actorId' | 'dedupeKey'>[];
}

/** Triage and assignment actions (US2, FR-020–FR-024, R-13, R-14). */
@Injectable()
export class WorkflowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: TicketsRepository,
    private readonly repo: WorkflowRepository,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Visible or 404 (FR-063): checked before anything that could reveal the ticket's state. */
  private async visible(actor: Actor, reference: string, tx?: Tx): Promise<Ticket> {
    const t = await this.tickets.findDetail(reference.toUpperCase(), tx);
    if (!t || !canSeeTicket(actor, t)) throw notFound();
    return t;
  }

  private async changed(reference: string): Promise<ApiError> {
    const current = await this.tickets.findDetail(reference.toUpperCase());
    return new ApiError('TICKET_CHANGED', 'This ticket changed while you were working.', {
      current: current ? toStaffDetail(current) : undefined,
    });
  }

  /**
   * The shared action pipeline inside `tx`: visibility → version check → relation and transition →
   * guarded update → events → audit. Throws ApiError; never writes when a check fails.
   */
  private async apply(
    tx: Tx,
    actor: Actor,
    ctx: AuditContext,
    reference: string,
    expectedVersion: number,
    action: Action,
    plan: (t: Ticket) => Promise<Change> | Change,
  ): Promise<void> {
    const t = await this.visible(actor, reference, tx);
    // A stale version first: the user acted on an old view, so show them the latest (W14c) rather
    // than a status or permission error computed from a state they have not seen.
    if (t.version !== expectedVersion) throw await this.changed(reference);
    const next = assertTransition(action, t.status, actorRelations(actor, t));
    const change = await plan(t);
    const statusChanged = next !== t.status;
    const ok = await this.repo.guardedUpdate(tx, t.id, expectedVersion, {
      ...change.data,
      ...(statusChanged && { status: next }),
    });
    if (!ok) throw await this.changed(reference);
    await this.repo.writeEvents(
      tx,
      change.events.map((e) => ({
        ...e,
        ticketId: t.id,
        actorId: actor.userId,
        ...(statusChanged && !e.fromStatus && { fromStatus: t.status, toStatus: next }),
      })),
    );
    await change.also?.(tx);
    await recordAudit(tx, {
      ...ctx,
      action: change.audit,
      targetType: 'Ticket',
      targetId: t.id,
      officeId: t.officeId,
      before: { status: t.status, version: t.version },
      after: { ...change.after, status: next, version: t.version + 1 },
    });
    await this.notifications.emit(
      tx,
      (change.notify ?? []).map((n) => ({
        ...n,
        ticketId: t.id,
        actorId: actor.userId,
        dedupeKey: `${action}:${t.id}:${t.version + 1}:${n.type}`,
      })),
    );
  }

  private async single(
    actor: Actor,
    ctx: AuditContext,
    reference: string,
    expectedVersion: number,
    action: Action,
    plan: (t: Ticket) => Promise<Change> | Change,
  ) {
    await this.prisma.$transaction((tx) =>
      this.apply(tx, actor, ctx, reference, expectedVersion, action, plan),
    );
    return toStaffDetail((await this.tickets.findDetail(reference.toUpperCase()))!);
  }

  // ── Actions ────────────────────────────────────────────────────────────────

  private async assignPlan(
    tx: Tx,
    teamId: number,
    assigneeId: string | null,
    priority: AssignInput['priority'] | undefined,
  ): Promise<Change> {
    const team = await tx.supportTeam.findUnique({ where: { id: teamId } });
    if (!team?.isActive) throw invalidField('teamId', 'Choose an active team.');
    if (assigneeId) {
      const member = await tx.teamMember.findFirst({
        where: { teamId, userId: assigneeId, user: { status: 'ACTIVE' } },
      });
      if (!member) throw invalidField('assigneeId', 'Choose an active member of this team.');
    }
    return {
      data: {
        teamId,
        assigneeId,
        ...(priority && { priority }),
        needsTriage: false,
        needsReassignment: false,
      },
      events: [
        {
          type: 'ASSIGNED',
          data: { teamId, teamName: team.name, assigneeId, ...(priority && { priority }) },
          visibleToRequester: true,
        },
      ],
      audit: 'TICKET_ASSIGNED',
      after: { teamId, assigneeId, priority },
      notify: [{ type: 'TICKET_ASSIGNED' }, { type: 'TICKET_STATUS_CHANGED' }],
    };
  }

  assign(actor: Actor, ctx: AuditContext, reference: string, input: AssignInput) {
    return this.single(actor, ctx, reference, input.expectedVersion, 'assign', () =>
      this.assignPlan(this.prisma, input.teamId, input.assigneeId, input.priority),
    );
  }

  setPriority(actor: Actor, ctx: AuditContext, reference: string, input: SetPriorityInput) {
    return this.single(actor, ctx, reference, input.expectedVersion, 'setPriority', (t) => ({
      data: { priority: input.priority },
      events: [
        {
          type: 'PRIORITY_CHANGED',
          data: { from: t.priority, priority: input.priority },
          visibleToRequester: true,
        },
      ],
      audit: 'TICKET_PRIORITY_CHANGED',
      after: { priority: input.priority },
    }));
  }

  reclassify(actor: Actor, ctx: AuditContext, reference: string, input: ReclassifyInput) {
    return this.single(actor, ctx, reference, input.expectedVersion, 'reclassify', async (t) => {
      const change: Change = {
        data: {},
        events: [],
        audit: 'TICKET_RECLASSIFIED',
        after: {},
      };
      if (input.categoryId !== undefined && input.categoryId !== t.categoryId) {
        const c = await this.prisma.category.findUnique({ where: { id: input.categoryId } });
        if (!c?.isActive) throw invalidField('categoryId', 'Choose an active category.');
        Object.assign(change.data, { categoryId: c.id, categoryNameSnapshot: c.name });
        change.events.push({
          type: 'CATEGORY_CHANGED',
          data: { from: t.categoryNameSnapshot, to: c.name },
          visibleToRequester: true,
        });
        change.after['categoryId'] = c.id;
      }
      if (input.systemId !== undefined && input.systemId !== t.systemId) {
        const s =
          input.systemId === null
            ? null
            : await this.prisma.informationSystem.findUnique({ where: { id: input.systemId } });
        if (input.systemId !== null && !s?.isActive)
          throw invalidField('systemId', 'Choose an active system.');
        Object.assign(change.data, {
          systemId: s?.id ?? null,
          systemNameSnapshot: s?.name ?? null,
        });
        change.events.push({
          type: 'SYSTEM_CHANGED',
          data: { from: t.systemNameSnapshot, to: s?.name ?? null },
          visibleToRequester: true,
        });
        change.after['systemId'] = s?.id ?? null;
      }
      if (!change.events.length)
        throw invalidField('categoryId', 'Change the category or the system.');
      return change;
    });
  }

  /** The original for a duplicate: visible to the actor, and not the ticket itself. */
  private async original(actor: Actor, reference: string | undefined, self?: string) {
    if (!reference) return null;
    const t = await this.tickets.findDetail(reference.toUpperCase());
    if (!t || !canSeeTicket(actor, t) || t.referenceNumber === self) {
      throw invalidField(
        'duplicateOfReference',
        'Enter the reference of another ticket you can see.',
      );
    }
    return t;
  }

  private rejectPlan(
    actor: Actor,
    input: Pick<RejectInput, 'reason' | 'note'>,
    original: Ticket | null,
  ) {
    return (t: Ticket): Change => {
      if (original?.id === t.id)
        throw invalidField('duplicateOfReference', 'A ticket cannot duplicate itself.');
      return {
        data: { rejectionReason: input.reason, rejectionNote: input.note ?? null },
        events: [
          {
            type: 'STATUS_CHANGED',
            data: {
              reason: input.reason,
              ...(original && { duplicateOf: original.referenceNumber }),
            },
            visibleToRequester: true,
          },
        ],
        audit: 'TICKET_REJECTED',
        notify: [{ type: 'TICKET_STATUS_CHANGED' }],
        after: { reason: input.reason, duplicateOf: original?.referenceNumber ?? null },
        also: original
          ? async (tx) => {
              await tx.ticketLink.create({
                data: {
                  fromTicketId: t.id,
                  toTicketId: original.id,
                  type: 'DUPLICATE_OF',
                  createdById: actor.userId,
                },
              });
              await this.repo.writeEvents(tx, [
                {
                  ticketId: original.id,
                  actorId: actor.userId,
                  type: 'LINKED',
                  data: { type: 'DUPLICATED_BY', reference: t.referenceNumber },
                  visibleToRequester: false,
                },
              ]);
            }
          : undefined,
      };
    };
  }

  async reject(actor: Actor, ctx: AuditContext, reference: string, input: RejectInput) {
    const original =
      input.reason === 'DUPLICATE'
        ? await this.original(actor, input.duplicateOfReference, reference.toUpperCase())
        : null;
    return this.single(
      actor,
      ctx,
      reference,
      input.expectedVersion,
      'reject',
      this.rejectPlan(actor, input, original),
    );
  }

  /** RELATED_TO between two visible tickets (FR-024). Triage in scope or the ticket's Team Lead. */
  async link(actor: Actor, ctx: AuditContext, reference: string, input: LinkInput) {
    const from = await this.visible(actor, reference);
    const rel = actorRelations(actor, from);
    if (!rel.has('triage') && !rel.has('teamLead'))
      throw new ApiError('FORBIDDEN', 'You cannot link this ticket.');
    const to = await this.original(actor, input.targetReference, from.referenceNumber).catch(() => {
      throw invalidField('targetReference', 'Enter the reference of another ticket you can see.');
    });
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.ticketLink.create({
          data: {
            fromTicketId: from.id,
            toTicketId: to!.id,
            type: 'RELATED_TO',
            createdById: actor.userId,
          },
        });
        await this.repo.writeEvents(tx, [
          {
            ticketId: from.id,
            actorId: actor.userId,
            type: 'LINKED',
            data: { type: 'RELATED_TO', reference: to!.referenceNumber },
            visibleToRequester: false,
          },
        ]);
        await recordAudit(tx, {
          ...ctx,
          action: 'TICKET_LINKED',
          targetType: 'Ticket',
          targetId: from.id,
          officeId: from.officeId,
          after: { type: 'RELATED_TO', to: to!.referenceNumber },
        });
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ApiError('CONFLICT', 'These tickets are already linked.');
      throw e;
    }
    return { from: from.referenceNumber, to: to!.referenceNumber, type: 'RELATED_TO' as const };
  }

  /**
   * Teams and their active members for the Assign dialog (T108, W13), with each member's open-ticket
   * count so work can be spread evenly (PO decision 2026-12-03). Teams are Bureau-wide: a regional
   * triage officer may route to a national team.
   */
  async assignable(actor: Actor, reference: string) {
    const t = await this.visible(actor, reference);
    const [teams, system] = await Promise.all([
      this.prisma.supportTeam.findMany({
        where: { isActive: true },
        orderBy: [{ tier: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          tier: true,
          leadUserId: true,
          office: { select: { name: true } },
          members: {
            where: { user: { status: 'ACTIVE' } },
            select: {
              user: { select: { id: true, firstName: true, lastName: true, rankOrPosition: true } },
            },
          },
        },
      }),
      t.systemId
        ? this.prisma.informationSystem.findUnique({
            where: { id: t.systemId },
            select: { defaultTeamId: true },
          })
        : null,
    ]);
    const ids = [...new Set(teams.flatMap((x) => x.members.map((m) => m.user.id)))];
    const counts = await this.prisma.ticket.groupBy({
      by: ['assigneeId'],
      where: { assigneeId: { in: ids }, status: { notIn: ['CLOSED', 'REJECTED'] } },
      _count: { _all: true },
    });
    const open = new Map(counts.map((c) => [c.assigneeId, c._count._all]));
    return teams.map((x) => ({
      id: x.id,
      name: x.name,
      tier: x.tier,
      office: x.office.name,
      isDefault: x.id === system?.defaultTeamId,
      members: x.members
        .map(({ user: u }) => ({
          id: u.id,
          name: `${u.rankOrPosition} ${u.firstName} ${u.lastName}`,
          isLead: u.id === x.leadUserId,
          openCount: open.get(u.id) ?? 0,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }));
  }

  // ── Working a ticket (US3, FR-022, FR-025, FR-031, FR-033) ────────────────

  /** Requester-visible support actions set the first response time once (FR-033). */
  private firstResponse(t: Ticket) {
    return t.firstResponseAt ? {} : { firstResponseAt: new Date() };
  }

  start(actor: Actor, ctx: AuditContext, reference: string, expectedVersion: number) {
    return this.single(actor, ctx, reference, expectedVersion, 'start', (t) => ({
      data: { ...this.firstResponse(t), ...(t.assigneeId ? {} : { assigneeId: actor.userId }) },
      events: [{ type: 'STATUS_CHANGED', visibleToRequester: true }],
      audit: 'TICKET_STARTED',
      after: {},
      notify: [{ type: 'TICKET_STATUS_CHANGED' }],
    }));
  }

  awaitRequester(actor: Actor, ctx: AuditContext, reference: string, input: AwaitRequesterInput) {
    return this.single(actor, ctx, reference, input.expectedVersion, 'awaitRequester', (t) => ({
      data: { ...this.firstResponse(t), pendingSince: new Date(), pendingReminderSentAt: null },
      events: [{ type: 'STATUS_CHANGED', visibleToRequester: true }],
      audit: 'TICKET_AWAITING_REQUESTER',
      after: {},
      notify: [{ type: 'TICKET_STATUS_CHANGED' }],
      // The question is posted as a public reply (data-model § State transitions).
      also: async (tx) => {
        const m = await tx.message.create({
          data: {
            ticketId: t.id,
            authorId: actor.userId,
            kind: 'PUBLIC_REPLY',
            body: input.message,
          },
        });
        await this.repo.writeEvents(tx, [
          {
            ticketId: t.id,
            actorId: actor.userId,
            type: 'MESSAGE_ADDED',
            data: { messageId: m.id, kind: 'PUBLIC_REPLY' },
            visibleToRequester: true,
          },
        ]);
      },
    }));
  }

  resume(actor: Actor, ctx: AuditContext, reference: string, expectedVersion: number) {
    return this.single(actor, ctx, reference, expectedVersion, 'resume', () => ({
      data: { pendingSince: null },
      events: [{ type: 'STATUS_CHANGED', visibleToRequester: true }],
      audit: 'TICKET_RESUMED',
      after: {},
      notify: [{ type: 'TICKET_STATUS_CHANGED' }],
    }));
  }

  resolve(actor: Actor, ctx: AuditContext, reference: string, input: ResolveInput) {
    return this.single(actor, ctx, reference, input.expectedVersion, 'resolve', (t) => ({
      data: {
        ...this.firstResponse(t),
        resolutionSummary: input.resolutionSummary,
        resolvedAt: new Date(),
      },
      events: [{ type: 'STATUS_CHANGED', visibleToRequester: true }],
      audit: 'TICKET_RESOLVED',
      after: { resolutionSummary: input.resolutionSummary },
      notify: [{ type: 'TICKET_RESOLVED' }],
    }));
  }

  /** A member of `teamId` who is active, or a 400 on `assigneeId`. */
  private async checkMember(teamId: number, userId: string) {
    const member = await this.prisma.teamMember.findFirst({
      where: { teamId, userId, user: { status: 'ACTIVE' } },
    });
    if (!member) throw invalidField('assigneeId', 'Choose an active member of this team.');
  }

  reassign(actor: Actor, ctx: AuditContext, reference: string, input: ReassignInput) {
    return this.single(actor, ctx, reference, input.expectedVersion, 'reassign', async (t) => {
      const teamId = input.teamId ?? t.teamId;
      const team = teamId
        ? await this.prisma.supportTeam.findUnique({ where: { id: teamId } })
        : null;
      if (!team?.isActive) throw invalidField('teamId', 'Choose an active team.');
      // A new team without a named assignee goes to that team's queue.
      const assigneeId =
        input.assigneeId !== undefined
          ? input.assigneeId
          : teamId === t.teamId
            ? t.assigneeId
            : null;
      if (assigneeId) await this.checkMember(team.id, assigneeId);
      if (team.id === t.teamId && assigneeId === t.assigneeId)
        throw invalidField('teamId', 'Choose a new team or assignee.');
      return {
        data: { teamId: team.id, assigneeId, needsReassignment: false },
        // `note` (not `reason`) keeps the internal reason out of the requester's timeline.
        events: [
          {
            type: 'REASSIGNED',
            data: { teamId: team.id, teamName: team.name, assigneeId, note: input.reason },
            visibleToRequester: true,
          },
        ],
        audit: 'TICKET_REASSIGNED',
        after: { teamId: team.id, assigneeId, reason: input.reason },
        notify: [
          { type: 'TICKET_ASSIGNED' },
          ...(t.assigneeId && t.assigneeId !== assigneeId
            ? [{ type: 'TICKET_REASSIGNED_AWAY' as const, previousAssigneeId: t.assigneeId }]
            : []),
        ],
      };
    });
  }

  escalate(actor: Actor, ctx: AuditContext, reference: string, input: EscalateInput) {
    return this.single(actor, ctx, reference, input.expectedVersion, 'escalate', async (t) => {
      const data: Prisma.TicketUncheckedUpdateManyInput = {};
      const rank = (p: string | null) => (p ? PRIORITIES.indexOf(p as Priority) : -1);
      if (input.priority) {
        if (rank(input.priority) <= rank(t.priority))
          throw invalidField('priority', 'Choose a higher priority than the current one.');
        data.priority = input.priority;
      }
      let team = t.teamId
        ? await this.prisma.supportTeam.findUnique({ where: { id: t.teamId } })
        : null;
      if (input.teamId) {
        const target = await this.prisma.supportTeam.findUnique({ where: { id: input.teamId } });
        if (!target?.isActive || target.tier <= (team?.tier ?? 0))
          throw invalidField('teamId', 'Choose an active team of a higher tier.');
        team = target;
        Object.assign(data, { teamId: target.id, assigneeId: null });
      }
      if (input.toLead) {
        if (!team?.leadUserId) throw invalidField('toLead', 'This team has no Team Lead.');
        data.assigneeId = team.leadUserId;
      }
      return {
        data,
        events: [
          {
            type: 'ESCALATED',
            data: {
              note: input.reason,
              ...(input.priority && { priority: input.priority }),
              ...(input.teamId && team && { teamId: team.id, teamName: team.name }),
              ...(input.toLead && { toLead: true }),
            },
            visibleToRequester: true,
          },
        ],
        audit: 'TICKET_ESCALATED',
        after: { reason: input.reason, ...data },
        notify: [{ type: 'TICKET_ESCALATED', newTeamId: input.teamId ?? null }],
      };
    });
  }

  // ── Requester closes or reopens (US4, FR-032) ─────────────────────────────

  confirm(actor: Actor, ctx: AuditContext, reference: string, expectedVersion: number) {
    return this.single(actor, ctx, reference, expectedVersion, 'confirm', () => ({
      data: { closedAt: new Date(), closedBy: 'REQUESTER' },
      events: [{ type: 'STATUS_CHANGED', visibleToRequester: true }],
      audit: 'TICKET_CONFIRMED',
      after: { closedBy: 'REQUESTER' },
    }));
  }

  reopen(actor: Actor, ctx: AuditContext, reference: string, input: ReopenInput) {
    return this.single(actor, ctx, reference, input.expectedVersion, 'reopen', async (t) => {
      const days = await this.settings.get('ticket.reopenWindowDays');
      // Exact N × 24 h from resolution (R-16); the same cut-off as auto-close.
      if (!t.resolvedAt || Date.now() >= t.resolvedAt.getTime() + days * 86_400_000) {
        throw new ApiError(
          'REOPEN_WINDOW_EXPIRED',
          `Tickets can be reopened within ${days} days of being resolved. Submit a new, related ticket instead.`,
        );
      }
      return {
        // The same assignee keeps it (FR-032); the resolution summary stays in history.
        data: { reopenCount: { increment: 1 }, resolvedAt: null },
        events: [{ type: 'REOPENED', data: { reason: input.reason }, visibleToRequester: true }],
        audit: 'TICKET_REOPENED',
        after: { reason: input.reason, reopenCount: t.reopenCount + 1 },
        notify: [{ type: 'TICKET_REOPENED' }],
      };
    });
  }

  // ── Bulk (at most 100; per-item results; successes committed together) ────

  private async bulk(
    items: { reference: string; expectedVersion: number }[],
    run: (tx: Tx, item: { reference: string; expectedVersion: number }) => Promise<void>,
  ): Promise<{ results: BulkResult[] }> {
    const results: BulkResult[] = [];
    await this.prisma.$transaction(
      async (tx) => {
        for (const item of items) {
          // Every check throws before the item's first write, so a failure leaves nothing half-done.
          try {
            await run(tx, item);
            results.push({ reference: item.reference, ok: true });
          } catch (e) {
            if (!(e instanceof ApiError)) throw e;
            results.push({
              reference: item.reference,
              ok: false,
              code: e.code,
              message: e.message,
            });
          }
        }
      },
      { timeout: 60_000 },
    );
    return { results };
  }

  async bulkReject(actor: Actor, ctx: AuditContext, input: BulkRejectInput) {
    const original =
      input.reason === 'DUPLICATE' ? await this.original(actor, input.duplicateOfReference) : null;
    const plan = this.rejectPlan(actor, input, original);
    return this.bulk(input.items, (tx, item) =>
      this.apply(tx, actor, ctx, item.reference, item.expectedVersion, 'reject', plan),
    );
  }

  async bulkAssign(actor: Actor, ctx: AuditContext, input: BulkAssignInput) {
    return this.bulk(input.items, (tx, item) =>
      this.apply(tx, actor, ctx, item.reference, item.expectedVersion, 'assign', () =>
        this.assignPlan(tx, input.teamId, null, input.priority),
      ),
    );
  }
}
