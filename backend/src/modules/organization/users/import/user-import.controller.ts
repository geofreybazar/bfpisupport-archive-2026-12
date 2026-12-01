import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import type { Request } from 'express';
import { ApiError } from '../../../../common/errors/api-error.js';
import { CurrentUser, RequirePermission } from '../../../../common/decorators/auth.decorators.js';
import type { Actor } from '../../../../common/security/actor.js';
import { auditContext } from '../../../../common/security/audit-context.js';
import { UserImportService } from './user-import.service.js';

const commitInput = z.strictObject({ previewId: z.uuid() });

@RequirePermission('admin.users')
@Controller('admin/users/import')
export class UserImportController {
  constructor(private readonly imports: UserImportService) {}

  @Get('template')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="isupport-personnel-template.csv"')
  template(): string {
    return this.imports.template();
  }

  @Post('preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } }))
  preview(@CurrentUser() actor: Actor, @UploadedFile() file: { buffer: Buffer } | undefined) {
    if (!file) {
      throw new ApiError('VALIDATION_FAILED', 'Choose a CSV file.', {
        fields: [{ path: 'file', code: 'required', message: 'Choose a CSV file.' }],
      });
    }
    return this.imports.preview(actor, file.buffer);
  }

  @Post('commit')
  @HttpCode(200)
  commit(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Body({ schema: commitInput }) body: z.infer<typeof commitInput>,
  ) {
    return this.imports.commit(actor, auditContext(req, actor), body.previewId);
  }

  @Get(':id/result.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="isupport-import-result.csv"')
  result(@CurrentUser() actor: Actor, @Param('id', ParseUUIDPipe) id: string): string {
    return this.imports.resultCsv(actor, id);
  }
}
