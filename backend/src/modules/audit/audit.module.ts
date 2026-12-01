import { Module } from '@nestjs/common';
import { AdminAuditHistoryController } from './audit.controller.js';

@Module({ controllers: [AdminAuditHistoryController] })
export class AuditModule {}
