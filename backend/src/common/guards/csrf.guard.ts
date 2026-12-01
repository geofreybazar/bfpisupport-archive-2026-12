import { timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../errors/api-error.js';
import { env } from '../../config/env.js';

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Double-submit token plus an Origin/Referer check on state-changing requests (R-07). */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (!UNSAFE.has(req.method)) return true;

    const origin = req.get('origin') ?? originOf(req.get('referer'));
    const cookie: unknown = req.cookies?.['csrf_token'];
    const header = req.get('x-csrf-token');
    const ok =
      origin === env().APP_ORIGIN &&
      typeof cookie === 'string' &&
      !!header &&
      safeEqual(cookie, header);
    if (!ok) throw new ApiError('CSRF_INVALID', 'Your request could not be verified.');
    return true;
  }
}

function originOf(referer: string | undefined): string | undefined {
  if (!referer) return undefined;
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}
