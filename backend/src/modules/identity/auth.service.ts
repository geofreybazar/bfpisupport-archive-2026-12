import { Injectable } from '@nestjs/common';
import { passwordProblem, type ChangePasswordInput, type SignInInput } from '@isupport/shared';
import bcrypt from 'bcrypt';
import type { Request, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import type { Actor } from '../../common/security/actor.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { recordAudit } from '../audit/audit.writer.js';
import { IdentityProvider } from './identity-provider.js';
import { SessionRepository } from './session.repository.js';
import { MfaService } from './mfa.service.js';
import { SessionService, sha256 } from './session.service.js';

const audit = (req: Request) => ({
  requestId: req.requestId ?? 'unknown',
  ipAddress: req.ip ?? null,
});

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityProvider,
    private readonly sessions: SessionService,
    private readonly sessionRepo: SessionRepository,
    private readonly mfa: MfaService,
    private readonly notifications: NotificationsService,
  ) {}

  async signIn(
    input: SignInInput,
    req: Request,
    res: Response,
  ): Promise<{ mfaRequired: false } | { mfaRequired: true; challengeId: string }> {
    const email = input.email.trim().toLowerCase();
    const result = await this.identity.verify(email, input.password);

    if (!result.ok) {
      // Unknown users are recorded by email hash only, so the log holds no data about non-users (R-17).
      await this.prisma.$transaction(async (tx) => {
        await recordAudit(tx, {
          ...audit(req),
          actorId: result.userId ?? null,
          actorEmailHash: result.userId ? null : sha256(email),
          action: 'AUTH_LOGIN_FAILED',
          targetType: 'User',
          targetId: result.userId ?? 'unknown',
        });
        if (result.reason === 'ACCOUNT_LOCKED' && result.justLocked) {
          await recordAudit(tx, {
            ...audit(req),
            actorId: result.userId,
            action: 'AUTH_LOCKED',
            targetType: 'User',
            targetId: result.userId,
          });
          // Tell the holder: a lockout they did not cause is a warning sign (FR-065a).
          await this.notifications.account(tx, {
            type: 'ACCOUNT_LOCKED',
            userId: result.userId,
            dedupeKey: `locked:${result.userId}:${Date.now()}`,
          });
        }
      });
      if (result.reason === 'ACCOUNT_LOCKED') {
        throw new ApiError('ACCOUNT_LOCKED', 'This account is temporarily locked.', {
          retryAfterSeconds: result.retryAfterSeconds,
        });
      }
      throw new ApiError('INVALID_CREDENTIALS', 'The email or password is incorrect.');
    }

    const mfa = await this.prisma.credential.findUnique({
      where: { userId: result.userId },
      select: { mfaEnabledAt: true },
    });
    if (mfa?.mfaEnabledAt) {
      // Password step passed; the session starts only after the second factor (FR-065b).
      return { mfaRequired: true, challengeId: await this.mfa.challengeFor(result.userId) };
    }

    await this.sessions.start(res, result.userId, req.get('user-agent'));
    await this.prisma.$transaction((tx) =>
      recordAudit(tx, {
        ...audit(req),
        actorId: result.userId,
        action: 'AUTH_LOGIN_SUCCESS',
        targetType: 'User',
        targetId: result.userId,
      }),
    );
    return { mfaRequired: false };
  }

  async me(actor: Actor) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        middleName: true,
        lastName: true,
        rankOrPosition: true,
        contactNumber: true,
        office: { select: { id: true, name: true, code: true } },
        credential: { select: { passwordChangedAt: true, mfaEnabledAt: true } },
      },
    });
    const { credential, ...profile } = user;
    return {
      ...profile,
      passwordChangedAt: credential?.passwordChangedAt ?? null,
      mfaEnabledAt: credential?.mfaEnabledAt ?? null,
      roles: actor.roles,
      permissions: [...actor.permissions],
      mustChangePassword: actor.mustChangePassword,
      mfaEnrollmentRequired: actor.mfaEnrollmentRequired,
    };
  }

  /** Changes the password and ends every other session of the user (R-05). */
  async changePassword(actor: Actor, input: ChangePasswordInput, req: Request): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { email: true, credential: { select: { passwordHash: true } } },
    });
    const current = user.credential?.passwordHash;
    if (!current || !(await bcrypt.compare(input.currentPassword, current))) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
        fields: [
          {
            path: 'currentPassword',
            code: 'incorrect',
            message: 'Your current password is incorrect.',
          },
        ],
      });
    }
    const problem =
      passwordProblem(input.newPassword, user.email) ??
      ((await bcrypt.compare(input.newPassword, current))
        ? 'Choose a password you have not used here.'
        : null);
    if (problem) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
        fields: [{ path: 'newPassword', code: 'policy', message: problem }],
      });
    }

    const passwordHash = await this.identity.hashPassword(input.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.credential.update({
        where: { userId: actor.userId },
        data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date() },
      });
      await this.sessionRepo.revokeAllForUser(tx, actor.userId, actor.familyId);
      await recordAudit(tx, {
        ...audit(req),
        actorId: actor.userId,
        action: 'AUTH_PASSWORD_CHANGED',
        targetType: 'User',
        targetId: actor.userId,
        officeId: actor.officeId,
      });
      await this.notifications.account(tx, {
        type: 'ACCOUNT_PASSWORD_CHANGED',
        userId: actor.userId,
        dedupeKey: `changed:${actor.userId}:${Date.now()}`,
      });
    });
  }
}
