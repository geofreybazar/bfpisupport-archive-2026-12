import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Permission } from '@isupport/shared';
import type { Request } from 'express';
import { forbidden } from '../errors/api-error.js';
import {
  IS_AUTHENTICATED,
  IS_PUBLIC,
  REQUIRED_PERMISSIONS,
} from '../decorators/auth.decorators.js';

/** Global, fail-closed: a handler with no @Public, @Authenticated or @RequirePermission is denied (§II, R-08). */
@Injectable()
export class PolicyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const actor = context.switchToHttp().getRequest<Request>().actor;
    if (actor && this.reflector.getAllAndOverride<boolean>(IS_AUTHENTICATED, targets)) return true;

    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(
      REQUIRED_PERMISSIONS,
      targets,
    );
    if (!required?.length || !actor) throw forbidden();
    if (!required.some((p) => actor.permissions.has(p))) throw forbidden();
    return true;
  }
}
