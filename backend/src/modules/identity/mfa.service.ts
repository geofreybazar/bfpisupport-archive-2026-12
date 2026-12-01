import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import type { Actor } from '../../common/security/actor.js';
import { env } from '../../config/env.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { recordAudit } from '../audit/audit.writer.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  decryptSecret,
  encryptSecret,
  newTotpSecret,
  otpauthUri,
  base32Encode,
  verifyTotp,
} from './domain/totp.js';
import { SessionService, sha256 } from './session.service.js';

const CHALLENGE_TTL_S = 5 * 60;
const RECOVERY_CODES = 10;
const key = () => Buffer.from(env().MFA_ENCRYPTION_KEY, 'base64');
const recoveryCode = () => {
  const raw = randomBytes(5).toString('hex').toUpperCase();
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
};
const normaliseRecovery = (code: string) => code.replace(/[\s-]/g, '').toUpperCase();

/** TOTP for administrators, with enforcement from settings (FR-065b, R-06). */
@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly sessions: SessionService,
    private readonly settings: SettingsService,
  ) {}

  /** A short-lived signed challenge proving the password step passed; no session yet. */
  challengeFor(userId: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, purpose: 'mfa' },
      { secret: env().JWT_SECRET, expiresIn: CHALLENGE_TTL_S },
    );
  }

  async verifyChallenge(
    challengeId: string,
    code: string,
    req: Request,
    res: Response,
  ): Promise<void> {
    let userId: string;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; purpose: string }>(challengeId, {
        secret: env().JWT_SECRET,
      });
      if (payload.purpose !== 'mfa') throw new Error('wrong purpose');
      userId = payload.sub;
    } catch {
      throw new ApiError('UNAUTHENTICATED', 'Your sign-in expired. Sign in again.');
    }
    const cred = await this.prisma.credential.findUnique({
      where: { userId },
      include: { user: { select: { status: true, officeId: true } } },
    });
    if (!cred?.mfaSecretEnc || !cred.mfaEnabledAt || cred.user.status !== 'ACTIVE') {
      throw new ApiError('UNAUTHENTICATED', 'Your sign-in expired. Sign in again.');
    }
    if (cred.lockedUntil && cred.lockedUntil > new Date()) {
      throw new ApiError('ACCOUNT_LOCKED', 'This account is temporarily locked.', {
        retryAfterSeconds: Math.ceil((cred.lockedUntil.getTime() - Date.now()) / 1000),
      });
    }
    const ctx = {
      requestId: req.requestId ?? 'unknown',
      ipAddress: req.ip ?? null,
      targetType: 'User',
      targetId: userId,
      officeId: cred.user.officeId,
    };

    const ok =
      verifyTotp(decryptSecret(cred.mfaSecretEnc, key()), code) ||
      (await this.useRecoveryCode(userId, code));
    if (!ok) {
      // Wrong codes count toward the same lockout as wrong passwords.
      const threshold = await this.settings.get('security.lockoutThreshold');
      const failedAttempts = cred.failedAttempts + 1;
      const lock = failedAttempts >= threshold;
      const minutes = await this.settings.get('security.lockoutMinutes');
      await this.prisma.$transaction(async (tx) => {
        await tx.credential.update({
          where: { userId },
          data: lock
            ? { failedAttempts: 0, lockedUntil: new Date(Date.now() + minutes * 60_000) }
            : { failedAttempts },
        });
        await recordAudit(tx, { ...ctx, actorId: userId, action: 'AUTH_MFA_FAILED' });
        if (lock) await recordAudit(tx, { ...ctx, actorId: userId, action: 'AUTH_LOCKED' });
      });
      throw new ApiError(
        'MFA_REQUIRED',
        'That code did not work. Try the current code from your app.',
      );
    }

    await this.sessions.start(res, userId, req.get('user-agent'));
    await this.prisma.$transaction(async (tx) => {
      await tx.credential.update({ where: { userId }, data: { failedAttempts: 0 } });
      await recordAudit(tx, {
        ...ctx,
        actorId: userId,
        action: 'AUTH_LOGIN_SUCCESS',
        after: { mfa: true },
      });
    });
  }

  private async useRecoveryCode(userId: string, code: string): Promise<boolean> {
    const hash = sha256(normaliseRecovery(code));
    const { count } = await this.prisma.mfaRecoveryCode.updateMany({
      where: { userId, codeHash: hash, usedAt: null },
      data: { usedAt: new Date() },
    });
    return count === 1;
  }

  /** Starts enrolment: stores a new encrypted secret (not yet active) and returns how to add it. */
  async enroll(actor: Actor): Promise<{ otpauthUri: string; secretForManualEntry: string }> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { email: true, credential: { select: { mfaEnabledAt: true } } },
    });
    if (user.credential?.mfaEnabledAt)
      throw new ApiError('CONFLICT', 'Two-step verification is already on.');
    const secret = newTotpSecret();
    await this.prisma.credential.update({
      where: { userId: actor.userId },
      data: { mfaSecretEnc: encryptSecret(secret, key()) },
    });
    return {
      otpauthUri: otpauthUri(secret, user.email),
      secretForManualEntry: base32Encode(secret)
        .replace(/(.{4})/g, '$1 ')
        .trim(),
    };
  }

  /** Confirms the first code, turns MFA on and returns recovery codes, shown once. */
  async activate(actor: Actor, code: string, req: Request): Promise<{ recoveryCodes: string[] }> {
    const cred = await this.prisma.credential.findUniqueOrThrow({
      where: { userId: actor.userId },
    });
    if (cred.mfaEnabledAt) throw new ApiError('CONFLICT', 'Two-step verification is already on.');
    if (!cred.mfaSecretEnc || !verifyTotp(decryptSecret(cred.mfaSecretEnc, key()), code)) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
        fields: [
          {
            path: 'code',
            code: 'invalid',
            message: 'That code did not work. Enter the current code from your app.',
          },
        ],
      });
    }
    const codes = Array.from({ length: RECOVERY_CODES }, recoveryCode);
    await this.prisma.$transaction(async (tx) => {
      await tx.credential.update({
        where: { userId: actor.userId },
        data: { mfaEnabledAt: new Date() },
      });
      await tx.mfaRecoveryCode.deleteMany({ where: { userId: actor.userId } });
      await tx.mfaRecoveryCode.createMany({
        data: codes.map((c) => ({ userId: actor.userId, codeHash: sha256(normaliseRecovery(c)) })),
      });
      await recordAudit(tx, {
        actorId: actor.userId,
        action: 'AUTH_MFA_ENROLLED',
        targetType: 'User',
        targetId: actor.userId,
        officeId: actor.officeId,
        requestId: req.requestId ?? 'unknown',
        ipAddress: req.ip ?? null,
      });
    });
    return { recoveryCodes: codes };
  }
}
