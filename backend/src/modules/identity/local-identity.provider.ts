import { Injectable } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { IdentityProvider, type VerifyResult } from './identity-provider.js';

const BCRYPT_COST = 12;
// Compared against when the email is unknown, so both paths take the same time.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-password', BCRYPT_COST);

@Injectable()
export class LocalIdentityProvider extends IdentityProvider {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {
    super();
  }

  hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_COST);
  }

  async verify(email: string, password: string): Promise<VerifyResult> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, status: true, credential: true },
    });
    const credential = user?.status === 'ACTIVE' ? user.credential : null;
    const matches = await bcrypt.compare(password, credential?.passwordHash ?? DUMMY_HASH);
    if (!user || !credential) return { ok: false, reason: 'INVALID_CREDENTIALS' };

    const now = new Date();
    if (credential.lockedUntil && credential.lockedUntil > now) {
      return this.locked(user.id, credential.lockedUntil, now, false);
    }
    if (matches) {
      if (credential.failedAttempts > 0 || credential.lockedUntil) {
        await this.prisma.credential.update({
          where: { userId: user.id },
          data: { failedAttempts: 0, lockedUntil: null },
        });
      }
      return { ok: true, userId: user.id };
    }

    const threshold = await this.settings.get('security.lockoutThreshold');
    const failedAttempts = credential.failedAttempts + 1;
    if (failedAttempts >= threshold) {
      const minutes = await this.settings.get('security.lockoutMinutes');
      const lockedUntil = new Date(now.getTime() + minutes * 60_000);
      await this.prisma.credential.update({
        where: { userId: user.id },
        data: { failedAttempts: 0, lockedUntil },
      });
      return this.locked(user.id, lockedUntil, now, true);
    }
    await this.prisma.credential.update({ where: { userId: user.id }, data: { failedAttempts } });
    return { ok: false, reason: 'INVALID_CREDENTIALS', userId: user.id };
  }

  private locked(userId: string, until: Date, now: Date, justLocked: boolean): VerifyResult {
    const retryAfterSeconds = Math.ceil((until.getTime() - now.getTime()) / 1000);
    return { ok: false, reason: 'ACCOUNT_LOCKED', userId, retryAfterSeconds, justLocked };
  }
}
