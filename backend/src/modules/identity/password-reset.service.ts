import { Injectable } from '@nestjs/common';
import { passwordProblem } from '@isupport/shared';
import type { Request } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { recordAudit } from '../audit/audit.writer.js';
import { AccountMailer } from './account-mailer.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { IdentityProvider } from './identity-provider.js';
import { PasswordTokenService } from './password-token.service.js';
import { SessionRepository } from './session.repository.js';
import { sha256 } from './session.service.js';

const PER_ACCOUNT_LIMIT = 3; // reset requests per 15 minutes per account (R-06)
const WINDOW_MS = 15 * 60_000;

/** Self-service reset and first-time set links (FR-065a, R-06, R-19). */
@Injectable()
export class PasswordResetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: PasswordTokenService,
    private readonly identity: IdentityProvider,
    private readonly sessions: SessionRepository,
    private readonly mailer: AccountMailer,
    private readonly notifications: NotificationsService,
  ) {}

  /** Always resolves the same way, so the response never reveals whether the account exists. */
  async requestReset(email: string, req: Request): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, status: true, officeId: true },
    });
    if (!user || user.status !== 'ACTIVE') return;
    const recent = await this.prisma.passwordToken.count({
      where: {
        userId: user.id,
        purpose: 'RESET',
        createdAt: { gt: new Date(Date.now() - WINDOW_MS) },
      },
    });
    if (recent >= PER_ACCOUNT_LIMIT) return;

    const token = await this.prisma.$transaction(async (tx) => {
      const t = await this.tokens.issue(tx, user.id, 'RESET');
      await recordAudit(tx, {
        actorId: null,
        action: 'AUTH_PASSWORD_RESET_REQUESTED',
        targetType: 'User',
        targetId: user.id,
        officeId: user.officeId,
        requestId: req.requestId ?? 'unknown',
        ipAddress: req.ip ?? null,
      });
      return t;
    });
    await this.mailer.send({
      toUserId: user.id,
      template: 'PASSWORD_RESET_LINK',
      link: this.mailer.linkFor(`/reset-password/${token}`),
    });
  }

  /** Consumes a RESET or INITIAL_SET token and sets the password; ends every session. */
  async reset(token: string, newPassword: string, req: Request): Promise<void> {
    const expired = () =>
      new ApiError('VALIDATION_FAILED', 'This link has expired or was already used.', {
        fields: [
          {
            path: 'token',
            code: 'expired',
            message: 'This link has expired or was already used. Request a new one.',
          },
        ],
      });
    const peek = await this.prisma.passwordToken.findUnique({
      where: { tokenHash: sha256(token) },
      select: { user: { select: { email: true } } },
    });
    if (!peek) throw expired();
    const problem = passwordProblem(newPassword, peek.user.email);
    if (problem) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
        fields: [{ path: 'newPassword', code: 'policy', message: problem }],
      });
    }
    const passwordHash = await this.identity.hashPassword(newPassword);
    await this.prisma.$transaction(async (tx) => {
      const used = await this.tokens.consume(tx, token);
      if (!used) throw expired();
      await tx.credential.update({
        where: { userId: used.userId },
        data: {
          passwordHash,
          mustChangePassword: false,
          passwordChangedAt: new Date(),
          failedAttempts: 0,
          lockedUntil: null,
        },
      });
      await this.sessions.revokeAllForUser(tx, used.userId);
      await recordAudit(tx, {
        actorId: used.userId,
        action: 'AUTH_PASSWORD_RESET',
        targetType: 'User',
        targetId: used.userId,
        requestId: req.requestId ?? 'unknown',
        ipAddress: req.ip ?? null,
        after: { via: used.purpose },
      });
      await this.notifications.account(tx, {
        type: 'ACCOUNT_PASSWORD_CHANGED',
        userId: used.userId,
        dedupeKey: `changed:${used.userId}:${Date.now()}`,
      });
    });
  }
}
