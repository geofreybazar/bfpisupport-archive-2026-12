import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { invalidField, notFound } from '../../common/errors/api-error.js';
import {
  Authenticated,
  CurrentUser,
  RequirePermission,
} from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { auditContext } from '../../common/security/audit-context.js';
import { AttachmentsService } from './attachments.service.js';

// The settings maximum is 50 MB; the service applies the live `attachment.maxBytes` below that.
const HARD_LIMIT = 50 * 1024 * 1024;
const id = new ParseUUIDPipe({ exceptionFactory: () => notFound() });

@Controller('attachments')
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  @RequirePermission('ticket.attach')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: HARD_LIMIT, files: 1 } }))
  stage(
    @CurrentUser() actor: Actor,
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
  ) {
    if (!file) throw invalidField('file', 'Choose a file.');
    return this.attachments.stage(actor, file);
  }

  @RequirePermission('ticket.attach')
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() actor: Actor, @Param('id', id) attachmentId: string): Promise<void> {
    return this.attachments.deleteStaged(actor, attachmentId);
  }

  // Visibility is checked per file in the service (canSeeTicket), so any signed-in user may ask.
  @Authenticated()
  @Get(':id/download')
  async download(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Res() res: Response,
    @Param('id', id) attachmentId: string,
  ): Promise<void> {
    const file = await this.attachments.download(actor, auditContext(req, actor), attachmentId);
    const ascii = file.name.replace(/[^\x20-\x7e]/g, '_');
    res.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(file.data.length),
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    res.end(file.data);
  }
}
