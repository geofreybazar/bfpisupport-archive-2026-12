import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { pageQuery } from '@isupport/shared';
import { z } from 'zod';
import { notFound } from '../../common/errors/api-error.js';
import { Authenticated, CurrentUser } from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const listQuery = pageQuery.extend({ unread: z.stringbool().optional() });
const id = new ParseUUIDPipe({ exceptionFactory: () => notFound() });

/** Each user's own notifications only (FR-044). Another user's id is 404. */
@Authenticated()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(
    @CurrentUser() actor: Actor,
    @Query({ schema: listQuery }) q: z.infer<typeof listQuery>,
  ) {
    const where = { userId: actor.userId, ...(q.unread && { readAt: null }) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select: {
          id: true,
          type: true,
          title: true,
          readAt: true,
          createdAt: true,
          ticket: { select: { referenceNumber: true } },
        },
      }),
      this.prisma.notification.count({ where }),
    ]);
    return {
      items: rows.map(({ ticket, ...n }) => ({ ...n, reference: ticket?.referenceNumber ?? null })),
      page: q.page,
      pageSize: q.pageSize,
      total,
    };
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() actor: Actor) {
    return {
      count: await this.prisma.notification.count({
        where: { userId: actor.userId, readAt: null },
      }),
    };
  }

  @Post('read-all')
  @HttpCode(204)
  async readAll(@CurrentUser() actor: Actor): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId: actor.userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  @Post(':id/read')
  @HttpCode(204)
  async read(@CurrentUser() actor: Actor, @Param('id', id) notificationId: string): Promise<void> {
    const { count } = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId: actor.userId },
      data: { readAt: new Date() },
    });
    if (!count) throw notFound();
  }
}
