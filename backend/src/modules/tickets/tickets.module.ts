import { Module } from '@nestjs/common';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { TicketsController } from './tickets.controller.js';
import { TicketListQueryBuilder } from './list/ticket-list.query.js';
import { MessagesService } from './messages.service.js';
import { TicketsRepository } from './tickets.repository.js';
import { TicketsService } from './tickets.service.js';

@Module({
  imports: [AttachmentsModule],
  controllers: [TicketsController],
  providers: [TicketsService, TicketsRepository, TicketListQueryBuilder, MessagesService],
  exports: [TicketsService, TicketsRepository, TicketListQueryBuilder],
})
export class TicketsModule {}
