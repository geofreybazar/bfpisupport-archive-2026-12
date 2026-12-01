import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorBody, ErrorCode, FieldError } from '@isupport/shared';

/** A typed API error. Code branches on `code`, never on `message` (constitution §IV). */
export class ApiClientError extends Error {
  readonly code: ErrorCode;
  readonly requestId?: string;
  readonly fields?: FieldError[];
  readonly current?: unknown;
  readonly retryAfterSeconds?: number;
  readonly status: number;

  constructor(
    status: number,
    body: ApiErrorBody['error'] | { code: ErrorCode; message: string; requestId?: string },
  ) {
    super(body.message);
    this.status = status;
    this.code = body.code;
    this.requestId = body.requestId;
    if ('fields' in body) this.fields = body.fields;
    if ('current' in body) this.current = body.current;
    if ('retryAfterSeconds' in body) this.retryAfterSeconds = body.retryAfterSeconds;
  }
}

const UNSAFE = new Set(['post', 'put', 'patch', 'delete']);

function readCookie(name: string): string | undefined {
  return document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

export const http = axios.create({ baseURL: '/api/v1', withCredentials: true, timeout: 30_000 });

/** Makes sure a CSRF cookie exists before the first state-changing request (R-07). */
async function ensureCsrf(): Promise<string> {
  let token = readCookie('csrf_token');
  if (!token) {
    await axios.get('/api/v1/auth/csrf', { withCredentials: true });
    token = readCookie('csrf_token');
  }
  return token ?? '';
}

http.interceptors.request.use(async (config) => {
  if (UNSAFE.has((config.method ?? 'get').toLowerCase())) {
    config.headers.set('X-CSRF-Token', await ensureCsrf());
  }
  return config;
});

// One refresh in flight at a time, shared by every request that hit TOKEN_EXPIRED (FIIS pattern).
let refreshing: Promise<void> | null = null;
const refreshOnce = (): Promise<void> => {
  refreshing ??= http
    .post('/auth/refresh', undefined, { _skipRefresh: true } as InternalAxiosRequestConfig)
    .then(() => undefined)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

declare module 'axios' {
  interface AxiosRequestConfig {
    _skipRefresh?: boolean;
    _retried?: boolean;
  }
}

/** Notified when the session is gone for good, so the app can show sign-in. */
export const sessionEvents = new EventTarget();

http.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<ApiErrorBody>) => {
    const config = error.config;
    const body = error.response?.data?.error;
    if (body?.code === 'TOKEN_EXPIRED' && config && !config._skipRefresh && !config._retried) {
      try {
        await refreshOnce();
        return http({ ...config, _retried: true });
      } catch {
        sessionEvents.dispatchEvent(new Event('expired'));
      }
    }
    if (body?.code === 'UNAUTHENTICATED') sessionEvents.dispatchEvent(new Event('expired'));
    if (body) throw new ApiClientError(error.response!.status, body);
    throw new ApiClientError(0, {
      code: 'INTERNAL',
      message: 'We could not reach iSUPPORT. Check your connection.',
    });
  },
);
