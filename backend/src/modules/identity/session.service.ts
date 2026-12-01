import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import type { AccessTokenPayload } from '../../common/guards/auth.guard.js';
import { env } from '../../config/env.js';
import { SessionRepository } from './session.repository.js';

const ACCESS_TTL_S = 15 * 60;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');
const randomToken = (): string => randomBytes(32).toString('base64url');

/** Access JWT + rotating refresh token in families with reuse detection (R-05, R-07). */
@Injectable()
export class SessionService {
  constructor(
    private readonly jwt: JwtService,
    private readonly sessions: SessionRepository,
  ) {}

  /** Starts a new session family. It ends 7 days after sign-in; rotation never extends it. */
  async start(res: Response, userId: string, userAgent: string | undefined): Promise<void> {
    const familyId = randomUUID();
    const familyExpiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.issue(res, userId, familyId, familyExpiresAt, userAgent);
  }

  /** Rotates a refresh token. Presenting an already-rotated token revokes the whole family. */
  async refresh(res: Response, presented: unknown, userAgent: string | undefined): Promise<void> {
    if (typeof presented !== 'string') throw this.unauthenticated(res);
    const token = await this.sessions.findByHash(sha256(presented));
    if (!token || token.revokedAt || token.familyExpiresAt <= new Date())
      throw this.unauthenticated(res);
    if (token.rotatedAt || !(await this.sessions.markRotated(token.id))) {
      await this.sessions.revokeFamily(token.familyId);
      throw this.unauthenticated(res);
    }
    await this.issue(res, token.userId, token.familyId, token.familyExpiresAt, userAgent);
  }

  async end(res: Response, presented: unknown): Promise<void> {
    if (typeof presented === 'string') {
      const token = await this.sessions.findByHash(sha256(presented));
      if (token) await this.sessions.revokeFamily(token.familyId);
    }
    this.clearCookies(res);
  }

  /** A readable CSRF cookie for the double-submit check (R-07). */
  setCsrfCookie(res: Response): void {
    res.cookie('csrf_token', randomToken(), { ...this.base(), httpOnly: false, path: '/' });
  }

  private async issue(
    res: Response,
    userId: string,
    familyId: string,
    familyExpiresAt: Date,
    userAgent: string | undefined,
  ): Promise<void> {
    const refreshToken = randomToken();
    await this.sessions.create({
      userId,
      familyId,
      tokenHash: sha256(refreshToken),
      expiresAt: familyExpiresAt,
      familyExpiresAt,
      userAgent: userAgent?.slice(0, 300) ?? null,
    });
    const payload: AccessTokenPayload = { sub: userId, fam: familyId };
    const access = await this.jwt.signAsync(payload, {
      secret: env().JWT_SECRET,
      expiresIn: ACCESS_TTL_S,
    });

    res.cookie('access_token', access, {
      ...this.base(),
      path: '/api',
      maxAge: ACCESS_TTL_S * 1000,
    });
    res.cookie('refresh_token', refreshToken, {
      ...this.base(),
      path: '/api/v1/auth',
      expires: familyExpiresAt,
    });
    this.setCsrfCookie(res);
  }

  private unauthenticated(res: Response): ApiError {
    this.clearCookies(res);
    return new ApiError('UNAUTHENTICATED', 'Please sign in.');
  }

  private clearCookies(res: Response): void {
    res.clearCookie('access_token', { ...this.base(), path: '/api' });
    res.clearCookie('refresh_token', { ...this.base(), path: '/api/v1/auth' });
  }

  private base(): CookieOptions {
    return { httpOnly: true, secure: env().COOKIE_SECURE, sameSite: 'strict' };
  }
}
