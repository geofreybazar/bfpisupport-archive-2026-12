import { Injectable } from '@nestjs/common';
import type { NotificationType } from '@isupport/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { env } from '../../config/env.js';
import { PrismaService, type Tx } from '../../prisma/prisma.service.js';
import { buildEmailPayload } from './domain/email-payload.js';
import { EMAILED, EVENT_LABELS } from './domain/notification-text.js';
import { resolveRecipients, type Participants } from './domain/resolve-recipients.js';
import { OutboxWorker } from './outbox/outbox.worker.js';

export interface TicketNotice {
  type: NotificationType;
  ticketId: string;
  /** One notification per person per key: a TicketEvent id, or e.g. "message:<id>". */
  dedupeKey: string;
  actorId: string | null;
  internal?: boolean;
  previousAssigneeId?: string | null;
  /** escalate to another team: notify its members too. */
  newTeamId?: number | null;
}

export interface AccountNotice {
  type: Extract<NotificationType, `ACCOUNT_${string}`>;
  userId: string;
  dedupeKey: string;
  /** A one-time link (set or reset password). Never logged. */
  link?: string;
}

/**
 * Writes in-app notifications and outbox emails inside the caller's transaction (FR-040, FR-043,
 * R-12): if the change commits, its notifications exist; SMTP is never on the request path.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxWorker,
  ) {}

  async emit(tx: Tx, notices: TicketNotice[]): Promise<void> {
    for (const n of notices) await this.emitOne(tx, n);
    if (notices.length) this.outbox.nudge();
  }

  private async emitOne(tx: Tx, n: TicketNotice): Promise<void> {
    const t = await tx.ticket.findUniqueOrThrow({
      where: { id: n.ticketId },
      select: {
        referenceNumber: true,
        categoryNameSnapshot: true,
        status: true,
        requesterId: true,
        assigneeId: true,
        office: { select: { path: true } },
        team: { select: { leadUserId: true, members: { select: { userId: true } } } },
      },
    });
    const ancestors = t.office.path.split('/').filter(Boolean);
    const ancestorPaths = ancestors.map((_, i) => `/${ancestors.slice(0, i + 1).join('/')}/`);
    // Sequential: a transaction is one connection, so parallel queries would only queue (and pg warns).
    const triage =
      n.type === 'TICKET_NEEDS_TRIAGE'
        ? await tx.user.findMany({
            where: {
              roles: { some: { role: 'TRIAGE_OFFICER' } },
              office: { path: { in: ancestorPaths } },
            },
            select: { id: true },
          })
        : [];
    const newTeam = n.newTeamId
      ? await tx.teamMember.findMany({ where: { teamId: n.newTeamId }, select: { userId: true } })
      : [];
    const p: Omit<Participants, 'active'> = {
      actorId: n.actorId,
      requesterId: t.requesterId,
      assigneeId: t.assigneeId,
      previousAssigneeId: n.previousAssigneeId ?? null,
      teamMemberIds: t.team?.members.map((m) => m.userId) ?? [],
      teamLeadId: t.team?.leadUserId ?? null,
      triageOfficerIds: triage.map((u) => u.id),
      newTeamMemberIds: newTeam.map((m) => m.userId),
      internal: n.internal ?? false,
    };
    const userIds = await this.recipients(tx, n.type, p);
    if (!userIds.length) return;

    const title = `${t.referenceNumber} · ${EVENT_LABELS[n.type]}`;
    const created = await tx.notification.createManyAndReturn({
      data: userIds.map((userId) => ({
        userId,
        ticketId: n.ticketId,
        dedupeKey: n.dedupeKey,
        type: n.type,
        title,
      })),
      skipDuplicates: true,
      select: { id: true, userId: true },
    });
    if (!EMAILED(n.type) || !created.length) return;
    const payload = buildEmailPayload(n.type, t, env().APP_ORIGIN);
    await tx.emailOutbox.createMany({
      data: created.map((c) => ({
        notificationId: c.id,
        toUserId: c.userId,
        type: n.type,
        dedupeKey: n.dedupeKey,
        ticketId: n.ticketId,
        payload: payload as unknown as Prisma.InputJsonValue,
      })),
      skipDuplicates: true,
    });
  }

  /** Resolves recipients, keeping only active accounts. */
  private async recipients(
    tx: Tx,
    type: NotificationType,
    p: Omit<Participants, 'active'>,
  ): Promise<string[]> {
    const candidates = [
      p.requesterId,
      p.assigneeId,
      p.previousAssigneeId,
      p.teamLeadId,
      p.accountHolderId,
      ...p.teamMemberIds,
      ...p.triageOfficerIds,
      ...(p.newTeamMemberIds ?? []),
      ...(p.affectedLeadIds ?? []),
    ].filter((id): id is string => !!id);
    const active = await tx.user.findMany({
      where: { id: { in: [...new Set(candidates)] }, status: 'ACTIVE' },
      select: { id: true },
    });
    return resolveRecipients(type, { ...p, active: new Set(active.map((u) => u.id)) });
  }

  /** A user was deactivated with open work: tell the leads of each affected team (US6 scenario 2). */
  async assignmentsNeedReassignment(
    tx: Tx,
    actorId: string,
    deactivatedUserId: string,
    leadIds: string[],
  ): Promise<void> {
    const userIds = await this.recipients(tx, 'ASSIGNMENTS_NEED_REASSIGNMENT', {
      actorId,
      requesterId: null,
      assigneeId: null,
      teamMemberIds: [],
      teamLeadId: null,
      triageOfficerIds: [],
      affectedLeadIds: leadIds,
    });
    if (!userIds.length) return;
    const dedupeKey = `deactivated:${deactivatedUserId}:${Date.now()}`;
    const created = await tx.notification.createManyAndReturn({
      data: userIds.map((userId) => ({
        userId,
        dedupeKey,
        type: 'ASSIGNMENTS_NEED_REASSIGNMENT' as const,
        title: EVENT_LABELS.ASSIGNMENTS_NEED_REASSIGNMENT,
      })),
      skipDuplicates: true,
      select: { id: true, userId: true },
    });
    await tx.emailOutbox.createMany({
      data: created.map((c) => ({
        notificationId: c.id,
        toUserId: c.userId,
        type: 'ASSIGNMENTS_NEED_REASSIGNMENT' as const,
        dedupeKey,
        payload: {
          event: EVENT_LABELS.ASSIGNMENTS_NEED_REASSIGNMENT,
          link: `${env().APP_ORIGIN}/queue?view=queue_team`,
        },
      })),
      skipDuplicates: true,
    });
    this.outbox.nudge();
  }

  /**
   * Account emails (FR-065a): outbox only, no in-app row, never subject to preferences. The holder gets
   * them even for their own change.
   */
  async account(db: Tx | PrismaService, n: AccountNotice): Promise<void> {
    await db.emailOutbox.createMany({
      data: [
        {
          toUserId: n.userId,
          type: n.type,
          dedupeKey: n.dedupeKey,
          payload: { event: EVENT_LABELS[n.type], ...(n.link && { link: n.link }) },
        },
      ],
      skipDuplicates: true,
    });
    this.outbox.nudge();
  }
}
