import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import {
  categoryInput,
  PRIORITIES,
  systemInput,
  teamInput,
  teamMembersInput,
  type CategoryInput,
  type SystemInput,
  type TeamInput,
} from '@isupport/shared';
import type { z } from 'zod';
import type { Request } from 'express';
import {
  Authenticated,
  CurrentUser,
  RequirePermission,
} from '../../common/decorators/auth.decorators.js';
import type { Actor } from '../../common/security/actor.js';
import { auditContext } from '../../common/security/audit-context.js';
import { SettingsService } from '../settings/settings.service.js';
import { CatalogService } from './catalog.service.js';

/** Reference data for forms (contracts/rest-api.md § Reference data). */
@Authenticated()
@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly settings: SettingsService,
  ) {}

  @Get('categories')
  categories() {
    return this.catalog.activeCategories();
  }

  @Get('systems')
  systems() {
    return this.catalog.activeSystems();
  }

  /** Live upload limits for the FileUpload hints; the server re-checks every file (FR-005). */
  @Get('attachment-limits')
  async attachmentLimits() {
    const s = await this.settings.all();
    return {
      maxBytes: s['attachment.maxBytes'],
      maxPerMessage: s['attachment.maxPerMessage'],
      maxPerTicket: s['attachment.maxPerTicket'],
      allowedKinds: s['attachment.allowedKinds'],
    };
  }

  @Get('priorities')
  async priorities() {
    const definitions = await this.settings.get('priority.definitions');
    return PRIORITIES.map((priority) => ({ priority, definition: definitions[priority] }));
  }
}

@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @RequirePermission('admin.teams')
  @Get('teams')
  teams() {
    return this.catalog.listTeams();
  }

  @RequirePermission('admin.teams')
  @Post('teams')
  createTeam(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Body({ schema: teamInput }) body: TeamInput,
  ) {
    return this.catalog.createTeam(actor, auditContext(req, actor), body);
  }

  @RequirePermission('admin.teams')
  @Patch('teams/:id')
  updateTeam(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: teamInput }) body: TeamInput,
  ) {
    return this.catalog.updateTeam(actor, auditContext(req, actor), id, body);
  }

  @RequirePermission('admin.teams')
  @Put('teams/:id/members')
  setMembers(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: teamMembersInput }) body: z.infer<typeof teamMembersInput>,
  ) {
    return this.catalog.setMembers(actor, auditContext(req, actor), id, body.userIds);
  }

  @RequirePermission('admin.teams')
  @Post('teams/:id/deactivate')
  @HttpCode(200)
  deactivateTeam(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.catalog.deactivateTeam(actor, auditContext(req, actor), id);
  }

  @RequirePermission('admin.catalog')
  @Get('systems')
  systems() {
    return this.catalog.listSystems();
  }

  @RequirePermission('admin.catalog')
  @Post('systems')
  createSystem(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Body({ schema: systemInput }) body: SystemInput,
  ) {
    return this.catalog.saveSystem(actor, auditContext(req, actor), null, body);
  }

  @RequirePermission('admin.catalog')
  @Patch('systems/:id')
  updateSystem(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: systemInput }) body: SystemInput,
  ) {
    return this.catalog.saveSystem(actor, auditContext(req, actor), id, body);
  }

  @RequirePermission('admin.catalog')
  @Post('systems/:id/deactivate')
  @HttpCode(200)
  deactivateSystem(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.catalog.deactivateSystem(actor, auditContext(req, actor), id);
  }

  @RequirePermission('admin.catalog')
  @Get('categories')
  categories() {
    return this.catalog.listCategories();
  }

  @RequirePermission('admin.catalog')
  @Post('categories')
  createCategory(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Body({ schema: categoryInput }) body: CategoryInput,
  ) {
    return this.catalog.saveCategory(auditContext(req, actor), null, body);
  }

  @RequirePermission('admin.catalog')
  @Patch('categories/:id')
  updateCategory(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: categoryInput }) body: CategoryInput,
  ) {
    return this.catalog.saveCategory(auditContext(req, actor), id, body);
  }

  @RequirePermission('admin.catalog')
  @Post('categories/:id/deactivate')
  @HttpCode(200)
  deactivateCategory(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.catalog.deactivateCategory(auditContext(req, actor), id);
  }
}
