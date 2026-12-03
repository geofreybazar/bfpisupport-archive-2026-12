import { Injectable } from '@nestjs/common';
import type {
  AddMessageInput,
  CreateTicketInput,
  MyTicketsQuery,
  TicketCreated,
  TicketStatus,
} from '@isupport/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { ApiError, forbidden, invalidField, notFound } from '../../common/errors/api-error.js';
import type { Actor } from '../../common/security/actor.js';
import type { AuditContext } from '../../common/security/audit-context.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AttachmentsService } from '../attachments/attachments.service.js';
import { recordAudit } from '../audit/audit.writer.js';
import { SettingsService } from '../settings/settings.service.js';
import { nextReferenceNumber } from './domain/reference-number.js';
import {
  toRequesterDetail,
  toRequesterSummary,
  toStaffDetail,
  toTimeline,
} from './domain/ticket-projections.js';
import { canSeeTicket, seesStaffView } from './domain/ticket-visibility.js';
import { TicketsRepository } from './tickets.repository.js';

const HOUR_MS = 60 * 60 * 1000;
const CLOSED: TicketStatus[] = ['CLOSED', 'REJECTED'];

const created = (t: {
  referenceNumber: string;
  status: TicketStatus;
  needsTriage: boolean;
  team: { name: string } | null;
}): TicketCreated => ({
  referenceNumber: t.referenceNumber,
  status: t.status,
  routedTo: t.team && !t.needsTriage ? { teamName: t.team.name } : 'triage',
});

/** Ticket intake and the requester's read paths (US1, FR-001–FR-010, FR-069). */
@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repo: TicketsRepository,
    private readonly settings: SettingsService,
    private readonly attachments: AttachmentsService,
  ) {}

  async create(
    actor: Actor,
    ctx: AuditContext,
    input: CreateTicketInput,
    idempotencyKey?: string,
  ): Promise<TicketCreated> {
    if (idempotencyKey) {
      const earlier = await this.repo.findIdempotent(actor.userId, idempotencyKey);
      if (earlier) return created(earlier);
    }
    await this.checkRateLimit(actor);

    const [category, system] = await Promise.all([
      this.prisma.category.findUnique({ where: { id: input.categoryId } }),
      input.systemId === null
        ? null
        : this.prisma.informationSystem.findUnique({
            where: { id: input.systemId },
            include: { defaultTeam: { select: { id: true, name: true, isActive: true } } },
          }),
    ]);
    if (!category?.isActive)
      throw invalidField('categoryId', 'Choose one of the listed categories.');
    if (input.systemId !== null && !system?.isActive)
      throw invalidField('systemId', 'Choose one of the listed systems, or "I\'m not sure".');
    // FR-023: the system's default team, otherwise the triage queue.
    const team = system?.defaultTeam?.isActive ? system.defaultTeam : null;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        const ticket = await tx.ticket.create({
          data: {
            referenceNumber: await nextReferenceNumber(tx, now),
            requesterId: actor.userId,
            officeId: actor.officeId,
            categoryId: category.id,
            categoryNameSnapshot: category.name,
            systemId: system?.id ?? null,
            systemNameSnapshot: system?.name ?? null,
            subject: input.subject,
            description: input.description,
            requesterUrgency: input.requesterUrgency ?? null,
            teamId: team?.id ?? null,
            needsTriage: !team,
            submittedAt: now,
          },
        });
        await this.attachments.attachStaged(tx, actor, input.attachmentIds, {
          ticketId: ticket.id,
        });
        await tx.ticketEvent.createMany({
          data: [
            {
              ticketId: ticket.id,
              actorId: actor.userId,
              type: 'SUBMITTED',
              toStatus: 'SUBMITTED',
              data: { attachments: input.attachmentIds.length },
              visibleToRequester: true,
              createdAt: now,
            },
            {
              ticketId: ticket.id,
              actorId: null,
              type: 'ROUTED',
              data: team ? { teamName: team.name } : { triage: true },
              visibleToRequester: true,
              createdAt: new Date(now.getTime() + 1),
            },
          ],
        });
        await recordAudit(tx, {
          ...ctx,
          action: 'TICKET_CREATED',
          targetType: 'Ticket',
          targetId: ticket.id,
          officeId: ticket.officeId,
          after: {
            referenceNumber: ticket.referenceNumber,
            categoryId: ticket.categoryId,
            systemId: ticket.systemId,
            teamId: ticket.teamId,
            needsTriage: ticket.needsTriage,
          },
        });
        // Outbox hook point: US5 (T1xx) writes TICKET_RECEIVED and the routing notifications here.
        if (idempotencyKey)
          await this.repo.saveIdempotencyKey(tx, actor.userId, idempotencyKey, ticket.id);
        return created({ ...ticket, team });
      });
    } catch (error) {
      // Two concurrent retries with one key: the loser returns the winner's ticket.
      if (
        idempotencyKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const earlier = await this.repo.findIdempotent(actor.userId, idempotencyKey);
        if (earlier) return created(earlier);
      }
      throw error;
    }
  }

  /** FR-010: at most N submissions per person per rolling hour. */
  private async checkRateLimit(actor: Actor): Promise<void> {
    const limit = await this.settings.get('ticket.submissionRateLimitPerHour');
    const recent = await this.repo.recentSubmissions(actor.userId, new Date(Date.now() - HOUR_MS));
    if (recent.length < limit) return;
    const freeAt = recent[recent.length - limit]!.getTime() + HOUR_MS;
    throw new ApiError(
      'RATE_LIMITED',
      'You have submitted many tickets in the last hour. Wait a while, then try again.',
      { retryAfterSeconds: Math.max(1, Math.ceil((freeAt - Date.now()) / 1000)) },
    );
  }

  async mine(actor: Actor, q: MyTicketsQuery) {
    const { items, total } = await this.repo.listMine(actor.userId, q);
    return { items: items.map(toRequesterSummary), page: q.page, pageSize: q.pageSize, total };
  }

  /** The ticket if the actor can see it, else 404 (FR-063); visibility before anything else. */
  private async visible(actor: Actor, referenceNumber: string) {
    const t = await this.repo.findDetail(referenceNumber.toUpperCase());
    if (!t || !canSeeTicket(actor, t)) throw notFound();
    return { t, staff: seesStaffView(actor, t) };
  }

  async detail(actor: Actor, referenceNumber: string) {
    const { t, staff } = await this.visible(actor, referenceNumber);
    return staff ? toStaffDetail(t) : toRequesterDetail(t);
  }

  async timeline(actor: Actor, referenceNumber: string, page: number, pageSize: number) {
    const { t, staff } = await this.visible(actor, referenceNumber);
    const [events, messages] = await this.repo.timeline(t.id);
    // shortcut: merged in memory (a ticket has tens of entries); page in SQL if tickets grow long.
    const items = toTimeline(events, messages, {
      userId: actor.userId,
      staff,
      teamName: t.team?.name ?? null,
    });
    return {
      items: items.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total: items.length,
    };
  }

  /** A requester's public reply with attachments (FR-009). Staff messages arrive with US3 (T106). */
  async addRequesterMessage(actor: Actor, referenceNumber: string, input: AddMessageInput) {
    const { t, staff } = await this.visible(actor, referenceNumber);
    if (t.requesterId !== actor.userId || input.kind !== 'PUBLIC_REPLY') throw forbidden();
    if (CLOSED.includes(t.status)) {
      throw new ApiError(
        'INVALID_TRANSITION',
        'This ticket is closed. Submit a new ticket instead.',
      );
    }
    const messageId = await this.prisma.$transaction(async (tx) => {
      const message = await tx.message.create({
        data: { ticketId: t.id, authorId: actor.userId, kind: 'PUBLIC_REPLY', body: input.body },
      });
      await this.attachments.attachStaged(tx, actor, input.attachmentIds, {
        ticketId: t.id,
        messageId: message.id,
      });
      await tx.ticketEvent.create({
        data: {
          ticketId: t.id,
          actorId: actor.userId,
          type: 'MESSAGE_ADDED',
          data: {
            messageId: message.id,
            kind: 'PUBLIC_REPLY',
            attachments: input.attachmentIds.length,
          },
          visibleToRequester: true,
        },
      });
      await tx.ticket.update({ where: { id: t.id }, data: { updatedAt: new Date() } });
      // A reply is ticket history (TicketEvent), not an audited action. Outbox hook point: US5 notifies the assignee or team of the reply.
      return message.id;
    });
    const [events, messages] = await this.repo.timeline(t.id);
    const items = toTimeline(events, messages, {
      userId: actor.userId,
      staff,
      teamName: t.team?.name ?? null,
    });
    return items.find((i) => i.id === messageId)!;
  }
}
