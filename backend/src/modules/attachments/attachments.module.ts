import { Module } from '@nestjs/common';
import { env } from '../../config/env.js';
import { AttachmentsController } from './attachments.controller.js';
import { AttachmentsService } from './attachments.service.js';
import { ClamdScanner, MalwareScanner, NoopScanner } from './scanner/malware-scanner.js';
import { AttachmentStorage, FilesystemStorage } from './storage/attachment-storage.js';

@Module({
  controllers: [AttachmentsController],
  providers: [
    AttachmentsService,
    { provide: AttachmentStorage, useClass: FilesystemStorage },
    // ClamAV when configured (required in production by env validation); otherwise the dev scanner.
    {
      provide: MalwareScanner,
      useFactory: () => (env().CLAMD_HOST ? new ClamdScanner() : new NoopScanner()),
    },
  ],
  exports: [AttachmentsService, AttachmentStorage],
})
export class AttachmentsModule {}
