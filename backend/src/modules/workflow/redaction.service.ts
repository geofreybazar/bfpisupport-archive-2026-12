import { Injectable } from '@nestjs/common';
import type { RedactionInput } from '@isupport/shared';
import { formatManila } from '@isupport/shared';
import { ApiError, notFound } from '../../common/errors/api-error.js';
import type { Actor } from '../../common/security/actor.js';
import type { AuditContext } from '../../common/security/audit-context.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AttachmentStorage } from '../attachments/storage/attachment-storage.js';
import { recordAudit } from '../audit/audit.writer.js';
import { canSeeTicket } from '../tickets/domain/ticket-visibility.js';
import { TicketsRepository } from '../tickets/tickets.repository.js';
import { actorRelations } from './domain/transitions.js';

/**
 * Removes personal data from a description, message or file (FR-034, R-18, PO-4: Administrators, and
 * Team Leads for their team's tickets). Allowed on closed and rejected tickets. The event and audit
 * entry record that it happened and why, never what was removed.
 */
@Injectable()
export class RedactionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: TicketsRepository,
    private readonly storage: AttachmentStorage,
  ) {}

  async redact(actor: Actor, ctx: AuditContext, reference: string, input: RedactionInput) {
    const t = await this.tickets.findDetail(reference.toUpperCase());
    if (!t || !canSeeTicket(actor, t)) throw notFound();
    // content.redact is checked by the route; a Team Lead must lead this ticket's team.
    const admin = actor.roles.includes('ADMINISTRATOR');
    if (!admin && !actorRelations(actor, t).has('teamLead')) {
      throw new ApiError(
        'FORBIDDEN',
        "Only an administrator or this team's lead can remove content.",
      );
    }
    const now = new Date();
    const placeholder = `[Redacted by support on ${formatManila(now)}]`;
    let fileKey: string | null = null;

    await this.prisma.$transaction(async (tx) => {
      if (input.target === 'description') {
        await tx.ticket.update({
          where: { id: t.id },
          data: { description: placeholder, version: { increment: 1 } },
        });
      } else if (input.target === 'message') {
        const { count } = await tx.message.updateMany({
          where: { id: input.targetId!, ticketId: t.id, redactedAt: null },
          data: { body: placeholder, redactedAt: now, redactedById: actor.userId },
        });
        if (!count) throw notFound();
      } else {
        const file = await tx.attachment.findFirst({
          where: { id: input.targetId!, ticketId: t.id, redactedAt: null },
        });
        if (!file) throw notFound();
        await tx.attachment.update({ where: { id: file.id }, data: { redactedAt: now } });
        fileKey = file.storageKey;
      }
      await tx.ticketEvent.create({
        data: {
          ticketId: t.id,
          actorId: actor.userId,
          type: 'REDACTED',
          // `note` keeps the reason out of the requester's timeline; they see "Some content was removed".
          data: { target: input.target, targetId: input.targetId ?? null, note: input.reason },
          visibleToRequester: true,
        },
      });
      await recordAudit(tx, {
        ...ctx,
        action: 'CONTENT_REDACTED',
        targetType: 'Ticket',
        targetId: t.id,
        officeId: t.officeId,
        after: { target: input.target, targetId: input.targetId ?? null, reason: input.reason },
      });
    });
    // After commit: a failed delete leaves an orphan file, never a visible one (the row is redacted).
    if (fileKey) await this.storage.remove(fileKey);
    return { redacted: input.target, at: now.toISOString() };
  }
}
