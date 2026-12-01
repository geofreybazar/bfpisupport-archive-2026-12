import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Permission } from '@isupport/shared';
import type { Request } from 'express';
import type { Actor } from '../security/actor.js';

export const IS_PUBLIC = 'auth:public';
export const IS_AUTHENTICATED = 'auth:authenticated';
export const REQUIRED_PERMISSIONS = 'auth:permissions';
export const ALLOW_DURING_ACCOUNT_SETUP = 'auth:allowDuringAccountSetup';

/** No session needed (sign-in, reset, health). Every route must carry this or @RequirePermission. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Any signed-in user (own profile, own session). */
export const Authenticated = () => SetMetadata(IS_AUTHENTICATED, true);

/** The user needs at least one of these permissions from any of their roles (R-08). */
export const RequirePermission = (...permissions: [Permission, ...Permission[]]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

/** Routes a user may call while they must still change their password or enrol in MFA (FR-065, FR-065b). */
export const AllowDuringAccountSetup = () => SetMetadata(ALLOW_DURING_ACCOUNT_SETUP, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Actor => {
    const actor = context.switchToHttp().getRequest<Request>().actor;
    if (!actor) throw new Error('CurrentUser used on a route without an authenticated actor');
    return actor;
  },
);
