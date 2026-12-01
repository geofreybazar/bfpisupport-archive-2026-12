import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiErrorBody, ErrorCode } from '@isupport/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { ApiError } from '../errors/api-error.js';
import { logger } from '../logging/logger.js';

const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'ATTACHMENT_TOO_LARGE',
  429: 'RATE_LIMITED',
};

const SAFE_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_FAILED: 'Some fields need attention.',
  TOKEN_EXPIRED: 'Your session has expired.',
  UNAUTHENTICATED: 'Please sign in.',
  INVALID_CREDENTIALS: 'The email or password is incorrect.',
  ACCOUNT_LOCKED: 'This account is temporarily locked.',
  PASSWORD_CHANGE_REQUIRED: 'Change your password to continue.',
  MFA_REQUIRED: 'Enter your verification code.',
  MFA_ENROLLMENT_REQUIRED: 'Set up two-step verification to continue.',
  FORBIDDEN: 'You do not have permission to do that.',
  CSRF_INVALID: 'Your request could not be verified. Reload the page and try again.',
  NOT_FOUND: 'We could not find that.',
  TICKET_CHANGED: 'This ticket changed. Showing the latest.',
  INVALID_TRANSITION: 'That action is not available for this ticket now.',
  CONFLICT: 'That conflicts with an existing record.',
  REOPEN_WINDOW_EXPIRED: 'This ticket can no longer be reopened.',
  ATTACHMENT_TOO_LARGE: 'The file is too large.',
  ATTACHMENT_TYPE_NOT_ALLOWED: 'This type of file is not allowed.',
  ATTACHMENT_REJECTED: 'This file cannot be accepted.',
  RATE_LIMITED: 'Too many requests. Please wait and try again.',
  INTERNAL: 'Something went wrong. Please try again.',
};

/** Maps every error to the single envelope; never leaks stack traces, SQL or internals (§II, §IV). */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const requestId = req.requestId ?? 'unknown';

    const { status, body } = this.toBody(exception, requestId);
    if (status >= 500) {
      logger.error('unhandled error', { requestId, path: req.path, error: exception });
    }
    if (body.error.code === 'RATE_LIMITED' && !res.getHeader('Retry-After')) {
      res.setHeader('Retry-After', '60');
    }
    res.status(status).json(body);
  }

  private toBody(exception: unknown, requestId: string): { status: number; body: ApiErrorBody } {
    const make = (status: number, code: ErrorCode, message = SAFE_MESSAGES[code], extra = {}) => ({
      status,
      body: { error: { code, message, requestId, ...extra } },
    });

    if (exception instanceof ApiError) {
      return make(exception.getStatus(), exception.code, exception.message, exception.extra);
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') return make(409, 'CONFLICT');
      if (exception.code === 'P2025') return make(404, 'NOT_FOUND');
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = STATUS_CODES[status] ?? (status >= 500 ? 'INTERNAL' : 'FORBIDDEN');
      return make(status, code);
    }
    return make(HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL');
  }
}
