import { Module } from '@nestjs/common';
import { TicketsModule } from '../tickets/tickets.module.js';
import { WorkflowController } from './workflow.controller.js';
import { WorkflowRepository } from './workflow.repository.js';
import { WorkflowService } from './workflow.service.js';

@Module({
  imports: [TicketsModule],
  controllers: [WorkflowController],
  providers: [WorkflowService, WorkflowRepository],
})
export class WorkflowModule {}
