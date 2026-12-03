import { Body, Controller, Get, Headers, Param, Post, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  addMessageInput,
  createTicketInput,
  myTicketsQuery,
  pageQuery,
  ticketListQuery,
  type TicketListQuery,
  type AddMessageInput,
  type CreateTicketInput,
  type MyTicketsQuery,
  type PageQuery,
} from '@isupport/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { invalidField } from '../../common/errors/api-error.js';
import {
  Authenticated,
  CurrentUser,
  RequirePermission,
} from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { auditContext } from '../../common/security/audit-context.js';
import { TicketListQueryBuilder } from './list/ticket-list.query.js';
import { MessagesService } from './messages.service.js';
import { TicketsService } from './tickets.service.js';

const idempotencyKey = z
  .string()
  .regex(/^[A-Za-z0-9_-]{8,100}$/)
  .optional();

@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly lists: TicketListQueryBuilder,
    private readonly messages: MessagesService,
  ) {}

  @RequirePermission('ticket.list.scoped')
  @Get()
  list(@CurrentUser() actor: Actor, @Query({ schema: ticketListQuery }) q: TicketListQuery) {
    return this.lists.list(actor, q);
  }

  // The per-person hourly limit (FR-010) is a setting enforced in the service; this caps bursts per IP.
  @RequirePermission('ticket.create')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post()
  create(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Body({ schema: createTicketInput }) body: CreateTicketInput,
    @Headers('idempotency-key') key: string | undefined,
  ) {
    const parsed = idempotencyKey.safeParse(key);
    if (!parsed.success)
      throw invalidField('Idempotency-Key', 'Use 8–100 letters, digits, - or _.');
    return this.tickets.create(actor, auditContext(req, actor), body, parsed.data);
  }

  @RequirePermission('ticket.read.own')
  @Get('mine')
  mine(@CurrentUser() actor: Actor, @Query({ schema: myTicketsQuery }) q: MyTicketsQuery) {
    return this.tickets.mine(actor, q);
  }

  // Visibility decides per ticket (canSeeTicket); invisible tickets are 404 (FR-063).
  @Authenticated()
  @Get(':ref')
  detail(@CurrentUser() actor: Actor, @Param('ref') ref: string) {
    return this.tickets.detail(actor, ref);
  }

  @Authenticated()
  @Get(':ref/timeline')
  timeline(
    @CurrentUser() actor: Actor,
    @Param('ref') ref: string,
    @Query({ schema: pageQuery }) q: PageQuery,
  ) {
    return this.tickets.timeline(actor, ref, q.page, q.pageSize);
  }

  @RequirePermission('ticket.read.own')
  @Post(':ref/messages')
  addMessage(
    @CurrentUser() actor: Actor,
    @Param('ref') ref: string,
    @Body({ schema: addMessageInput }) body: AddMessageInput,
  ) {
    return this.messages.add(actor, ref, body);
  }
}
