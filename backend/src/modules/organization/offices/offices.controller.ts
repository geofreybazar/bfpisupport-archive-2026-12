import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common';
import { createOfficeInput, moveOfficeInput, unitInput, updateOfficeInput } from '@isupport/shared';
import { z } from 'zod';
import type { Request } from 'express';
import { CurrentUser, RequirePermission } from '../../../common/decorators/auth.decorators.js';
import type { Actor } from '../../../common/security/actor.js';
import { auditContext } from '../../../common/security/audit-context.js';
import { OfficesService } from './offices.service.js';

const updateUnitInput = z.strictObject({
  name: unitInput.shape.name.optional(),
  isActive: z.boolean().optional(),
});

@RequirePermission('admin.offices')
@Controller('admin')
export class OfficesController {
  constructor(private readonly offices: OfficesService) {}

  /** Flat list of the admin's subtree, ordered by path; the client renders the tree. */
  @Get('offices/tree')
  tree(@CurrentUser() actor: Actor) {
    return this.offices.list(actor);
  }

  @Get('offices')
  list(@CurrentUser() actor: Actor) {
    return this.offices.list(actor);
  }

  @Get('offices/:id')
  get(@CurrentUser() actor: Actor, @Param('id', ParseIntPipe) id: number) {
    return this.offices.get(actor, id);
  }

  @Post('offices')
  create(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Body({ schema: createOfficeInput }) body: z.infer<typeof createOfficeInput>,
  ) {
    return this.offices.create(actor, auditContext(req, actor), body);
  }

  @Patch('offices/:id')
  rename(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updateOfficeInput }) body: z.infer<typeof updateOfficeInput>,
  ) {
    return this.offices.rename(actor, auditContext(req, actor), id, body.name);
  }

  @Post('offices/:id/move')
  move(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: moveOfficeInput }) body: z.infer<typeof moveOfficeInput>,
  ) {
    return this.offices.move(actor, auditContext(req, actor), id, body.parentId);
  }

  @Post('offices/:id/deactivate')
  deactivate(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.offices.deactivate(actor, auditContext(req, actor), id);
  }

  @Get('offices/:id/units')
  units(@CurrentUser() actor: Actor, @Param('id', ParseIntPipe) id: number) {
    return this.offices.listUnits(actor, id);
  }

  @Post('offices/:id/units')
  createUnit(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: unitInput }) body: z.infer<typeof unitInput>,
  ) {
    return this.offices.createUnit(actor, auditContext(req, actor), id, body.name);
  }

  @Patch('units/:id')
  updateUnit(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updateUnitInput }) body: z.infer<typeof updateUnitInput>,
  ) {
    return this.offices.updateUnit(actor, auditContext(req, actor), id, body);
  }
}
