import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { MailTransport } from './outbox/mail-transport.js';
import { OutboxWorker } from './outbox/outbox.worker.js';

// Global: tickets, workflow, jobs, users and identity all emit notifications.
@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, OutboxWorker, MailTransport],
  exports: [NotificationsService],
})
export class NotificationsModule {}
