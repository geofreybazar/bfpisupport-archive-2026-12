// Stable machine-readable error codes (contracts/conventions.md). Clients branch on `code` only.
export const ERROR_STATUS = {
  VALIDATION_FAILED: 400,
  TOKEN_EXPIRED: 401,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  ACCOUNT_LOCKED: 403,
  PASSWORD_CHANGE_REQUIRED: 403,
  MFA_REQUIRED: 403,
  MFA_ENROLLMENT_REQUIRED: 403,
  FORBIDDEN: 403,
  CSRF_INVALID: 403,
  NOT_FOUND: 404,
  TICKET_CHANGED: 409,
  INVALID_TRANSITION: 409,
  CONFLICT: 409,
  REOPEN_WINDOW_EXPIRED: 410,
  ATTACHMENT_TOO_LARGE: 413,
  ATTACHMENT_TYPE_NOT_ALLOWED: 415,
  ATTACHMENT_REJECTED: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export interface FieldError {
  path: string;
  code: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    requestId: string;
    fields?: FieldError[];
    /** Only for TICKET_CHANGED: the latest ticket DTO. */
    current?: unknown;
    /** Only for ACCOUNT_LOCKED. */
    retryAfterSeconds?: number;
  };
}
