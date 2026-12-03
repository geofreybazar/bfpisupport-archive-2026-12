import { HttpException } from '@nestjs/common';
import { ERROR_STATUS, type ErrorCode, type FieldError } from '@isupport/shared';

export interface ApiErrorExtra {
  fields?: FieldError[];
  current?: unknown;
  retryAfterSeconds?: number;
}

/** The one way services raise an error the client may branch on (constitution §IV). */
export class ApiError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly extra: ApiErrorExtra = {},
  ) {
    super(message, ERROR_STATUS[code]);
  }
}

/** Out-of-scope and non-existent records are indistinguishable (FR-063). */
export const notFound = (): ApiError => new ApiError('NOT_FOUND', 'We could not find that.');
export const forbidden = (): ApiError =>
  new ApiError('FORBIDDEN', 'You do not have permission to do that.');

/** A 400 for one field, shown next to that field and in the error summary. */
export const invalidField = (path: string, message: string): ApiError =>
  new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
    fields: [{ path, code: 'invalid', message }],
  });
