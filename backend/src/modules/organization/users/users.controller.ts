import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  createUserInput,
  pageQuery,
  setRolesInput,
  updateUserInput,
  type CreateUserInput,
  type UpdateUserInput,
} from '@isupport/shared';
import { z } from 'zod';
import type { Request } from 'express';
import { CurrentUser, RequirePermission } from '../../../common/decorators/auth.decorators.js';
import type { Actor } from '../../../common/security/actor.js';
import { auditContext } from '../../../common/security/audit-context.js';
import { toUserDto, UsersService } from './users.service.js';

const listQuery = pageQuery.extend({ q: z.string().trim().max(100).optional() });
const uuid = new ParseUUIDPipe({ version: '7' });

@RequirePermission('admin.users')
@Controller('admin/users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(@CurrentUser() actor: Actor, @Query({ schema: listQuery }) q: z.infer<typeof listQuery>) {
    return this.users.list(actor, q.q, q.page, q.pageSize);
  }

  @Post()
  create(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Body({ schema: createUserInput }) body: CreateUserInput,
  ) {
    return this.users.create(actor, auditContext(req, actor), body);
  }

  @Get(':id')
  async get(@CurrentUser() actor: Actor, @Param('id', uuid) id: string) {
    return toUserDto(await this.users.get(actor, id));
  }

  @Patch(':id')
  update(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', uuid) id: string,
    @Body({ schema: updateUserInput }) body: UpdateUserInput,
  ) {
    return this.users.update(actor, auditContext(req, actor), id, body);
  }

  @Put(':id/roles')
  setRoles(
    @CurrentUser() actor: Actor,
    @Req() req: Request,
    @Param('id', uuid) id: string,
    @Body({ schema: setRolesInput }) body: z.infer<typeof setRolesInput>,
  ) {
    return this.users.setRoles(actor, auditContext(req, actor), id, body.roles);
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(@CurrentUser() actor: Actor, @Req() req: Request, @Param('id', uuid) id: string) {
    return this.users.deactivate(actor, auditContext(req, actor), id);
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  reactivate(@CurrentUser() actor: Actor, @Req() req: Request, @Param('id', uuid) id: string) {
    return this.users.reactivate(actor, auditContext(req, actor), id);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  resetPassword(@CurrentUser() actor: Actor, @Req() req: Request, @Param('id', uuid) id: string) {
    return this.users.resetPassword(actor, auditContext(req, actor), id);
  }

  @Post(':id/unlock')
  @HttpCode(204)
  unlock(@CurrentUser() actor: Actor, @Req() req: Request, @Param('id', uuid) id: string) {
    return this.users.unlock(actor, auditContext(req, actor), id);
  }

  @Post(':id/reset-mfa')
  @HttpCode(204)
  resetMfa(@CurrentUser() actor: Actor, @Req() req: Request, @Param('id', uuid) id: string) {
    return this.users.resetMfa(actor, auditContext(req, actor), id);
  }
}
