import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Permission } from '@isupport/shared';
import type { Request } from 'express';
import type { Actor } from '../security/actor.js';

export const IS_PUBLIC = 'auth:public';
export const IS_AUTHENTICATED = 'auth:authenticated';
export const REQUIRED_PERMISSIONS = 'auth:permissions';
export const ALLOW_PENDING_PASSWORD_CHANGE = 'auth:allowPendingPasswordChange';

/** No session needed (sign-in, reset, health). Every route must carry this or @RequirePermission. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Any signed-in user (own profile, own session). */
export const Authenticated = () => SetMetadata(IS_AUTHENTICATED, true);

/** The user needs at least one of these permissions from any of their roles (R-08). */
export const RequirePermission = (...permissions: [Permission, ...Permission[]]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

/** Routes a user who must still change their initial password may call (FR-065). */
export const AllowPendingPasswordChange = () => SetMetadata(ALLOW_PENDING_PASSWORD_CHANGE, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Actor => {
    const actor = context.switchToHttp().getRequest<Request>().actor;
    if (!actor) throw new Error('CurrentUser used on a route without an authenticated actor');
    return actor;
  },
);
