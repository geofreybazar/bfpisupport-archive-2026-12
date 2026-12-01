import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ApiError } from '../errors/api-error.js';
import { ALLOW_DURING_ACCOUNT_SETUP, IS_PUBLIC } from '../decorators/auth.decorators.js';
import { ActorRepository } from '../../modules/identity/actor.repository.js';
import { env } from '../../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  fam: string;
}

/** Global: resolves the access cookie into a fresh Actor (FR-061, FR-065). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly actors: ActorRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const token: unknown = req.cookies?.['access_token'];
    if (typeof token !== 'string') throw new ApiError('TOKEN_EXPIRED', 'Your session has expired.');

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { secret: env().JWT_SECRET });
    } catch {
      throw new ApiError('TOKEN_EXPIRED', 'Your session has expired.');
    }

    const actor = await this.actors.load(payload.sub, payload.fam);
    if (!actor) throw new ApiError('UNAUTHENTICATED', 'Please sign in.');
    req.actor = actor;

    const setupAllowed = this.reflector.getAllAndOverride<boolean>(
      ALLOW_DURING_ACCOUNT_SETUP,
      targets,
    );
    if (actor.mustChangePassword && !setupAllowed) {
      throw new ApiError('PASSWORD_CHANGE_REQUIRED', 'Change your password to continue.');
    }
    if (actor.mfaEnrollmentRequired && !setupAllowed) {
      throw new ApiError('MFA_ENROLLMENT_REQUIRED', 'Set up two-step verification to continue.');
    }
    return true;
  }
}
