import { Module } from '@nestjs/common';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { TicketsModule } from '../tickets/tickets.module.js';
import { RedactionService } from './redaction.service.js';
import { WorkflowController } from './workflow.controller.js';
import { WorkflowRepository } from './workflow.repository.js';
import { WorkflowService } from './workflow.service.js';

@Module({
  imports: [TicketsModule, AttachmentsModule],
  controllers: [WorkflowController],
  providers: [WorkflowService, WorkflowRepository, RedactionService],
})
export class WorkflowModule {}
