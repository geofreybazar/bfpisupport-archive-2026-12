import { Module } from '@nestjs/common';
import { AdminAuditHistoryController } from './audit.controller.js';
import { AuditLogController } from './audit-log.controller.js';

@Module({ controllers: [AdminAuditHistoryController, AuditLogController] })
export class AuditModule {}
