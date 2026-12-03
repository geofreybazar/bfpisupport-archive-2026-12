import { Injectable } from '@nestjs/common';
import type { AddMessageInput, TicketStatus } from '@isupport/shared';
import { ApiError, forbidden } from '../../common/errors/api-error.js';
import type { Actor } from '../../common/security/actor.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AttachmentsService } from '../attachments/attachments.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { actorRelations, type Relation } from '../workflow/domain/transitions.js';
import { toTimeline } from './domain/ticket-projections.js';
import { TicketsRepository } from './tickets.repository.js';
import { TicketsService } from './tickets.service.js';

const CLOSED: TicketStatus[] = ['CLOSED', 'REJECTED'];
// authorization-matrix §3: who may post each kind on an open ticket.
const MAY_POST: Record<AddMessageInput['kind'], Relation[]> = {
  PUBLIC_REPLY: ['assignee', 'teamLead', 'triage', 'requester'],
  INTERNAL_NOTE: ['assignee', 'teamLead', 'triage'],
};

/** Replies and internal notes, with attachments (FR-009, FR-033, FR-041). */
@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: TicketsService,
    private readonly repo: TicketsRepository,
    private readonly attachments: AttachmentsService,
    private readonly notifications: NotificationsService,
  ) {}

  async add(actor: Actor, referenceNumber: string, input: AddMessageInput) {
    const { t, staff } = await this.tickets.visible(actor, referenceNumber);
    const relations = actorRelations(actor, t);
    // The kind is the client's request; the server decides whether this actor may post it.
    if (!MAY_POST[input.kind].some((r) => relations.has(r))) throw forbidden();
    if (input.kind === 'INTERNAL_NOTE' && !actor.permissions.has('ticket.message.internal'))
      throw forbidden();
    if (CLOSED.includes(t.status)) {
      throw new ApiError(
        'INVALID_TRANSITION',
        'This ticket is closed. Submit a new ticket instead.',
      );
    }
    const fromRequester = t.requesterId === actor.userId && !relations.has('assignee');
    const staffPublic = input.kind === 'PUBLIC_REPLY' && !fromRequester;

    const messageId = await this.prisma.$transaction(async (tx) => {
      const message = await tx.message.create({
        data: { ticketId: t.id, authorId: actor.userId, kind: input.kind, body: input.body },
      });
      await this.attachments.attachStaged(tx, actor, input.attachmentIds, {
        ticketId: t.id,
        messageId: message.id,
      });
      const now = new Date();
      await tx.ticketEvent.create({
        data: {
          ticketId: t.id,
          actorId: actor.userId,
          type: 'MESSAGE_ADDED',
          data: {
            messageId: message.id,
            kind: input.kind,
            attachments: input.attachmentIds.length,
          },
          visibleToRequester: input.kind === 'PUBLIC_REPLY',
          createdAt: now,
        },
      });
      // A requester reply on a waiting ticket resumes it (FR-031). Guarded by version: if staff
      // changed the ticket meanwhile, the reply still posts and the status is left to them.
      if (fromRequester && t.status === 'PENDING_USER_RESPONSE') {
        const { count } = await tx.ticket.updateMany({
          where: { id: t.id, version: t.version, status: 'PENDING_USER_RESPONSE' },
          data: { status: 'IN_PROGRESS', pendingSince: null, version: { increment: 1 } },
        });
        if (count) {
          await tx.ticketEvent.create({
            data: {
              ticketId: t.id,
              actorId: null,
              type: 'STATUS_CHANGED',
              fromStatus: 'PENDING_USER_RESPONSE',
              toStatus: 'IN_PROGRESS',
              data: { cause: 'requester_reply' },
              visibleToRequester: true,
              createdAt: new Date(now.getTime() + 1),
            },
          });
        }
      }
      await tx.ticket.updateMany({ where: { id: t.id }, data: { updatedAt: now } });
      // FR-033: the first public reply from support is the first response; set once.
      if (staffPublic) {
        await tx.ticket.updateMany({
          where: { id: t.id, firstResponseAt: null },
          data: { firstResponseAt: now },
        });
      }
      // The other side hears of a public reply; an internal note notifies nobody (FR-041).
      if (input.kind === 'PUBLIC_REPLY') {
        await this.notifications.emit(tx, [
          {
            type: fromRequester ? 'TICKET_REQUESTER_REPLY' : 'TICKET_PUBLIC_REPLY',
            ticketId: t.id,
            dedupeKey: `message:${message.id}`,
            actorId: actor.userId,
          },
        ]);
      }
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
