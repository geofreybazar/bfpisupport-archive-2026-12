import { Body, Controller, Get, Param, Patch, Req } from '@nestjs/common';
import { SETTING_SCHEMAS, isSettingKey } from '@isupport/shared';
import { z } from 'zod';
import type { Request } from 'express';
import type { Prisma } from '../../generated/prisma/client.js';
import { ApiError, notFound } from '../../common/errors/api-error.js';
import { CurrentUser, RequirePermission } from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { auditContext } from '../../common/security/audit-context.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { recordAudit } from '../audit/audit.writer.js';
import { SettingsRepository } from './settings.repository.js';
import { SettingsService } from './settings.service.js';

const settingBody = z.strictObject({ value: z.unknown() });

@RequirePermission('admin.settings')
@Controller('admin/settings')
export class SettingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly repo: SettingsRepository,
  ) {}

  @Get()
  all() {
    return this.settings.all();
  }

  /** Validates the value with the key's own schema; writes and audits in one transaction (FR-035, FR-060). */
  @Patch(':key')
  async update(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('key') key: string,
    @Body({ schema: settingBody }) body: z.infer<typeof settingBody>,
  ) {
    if (!isSettingKey(key)) throw notFound();
    const parsed = SETTING_SCHEMAS[key].safeParse(body.value);
    if (!parsed.success) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
        fields: parsed.error.issues.map((i) => ({
          path: ['value', ...i.path].join('.'),
          code: i.code,
          message: i.message,
        })),
      });
    }
    const before = await this.settings.get(key);
    await this.prisma.$transaction(async (tx) => {
      await this.repo.upsert(tx, key, parsed.data as Prisma.InputJsonValue, actor.userId);
      await recordAudit(tx, {
        ...auditContext(req, actor),
        action: 'SETTING_CHANGED',
        targetType: 'Setting',
        targetId: key,
        before: { value: before as unknown },
        after: { value: parsed.data as unknown },
      });
    });
    this.settings.invalidate();
    return { key, value: parsed.data };
  }
}
