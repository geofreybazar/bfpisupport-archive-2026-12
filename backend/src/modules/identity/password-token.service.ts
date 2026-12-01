import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService, type Tx } from '../../prisma/prisma.service.js';
import { sha256 } from './session.service.js';

export type PasswordTokenPurpose = 'RESET' | 'INITIAL_SET';

const LIFETIME_MS: Record<PasswordTokenPurpose, number> = {
  RESET: 30 * 60_000,
  INITIAL_SET: 72 * 60 * 60_000,
};

/** Single-use, hashed, time-limited password links (FR-065a, R-06, R-19). */
@Injectable()
export class PasswordTokenService {
  constructor(private readonly prisma: PrismaService) {}

  /** Issues a token and invalidates the user's earlier unused ones. Returns the plaintext once. */
  async issue(tx: Tx, userId: string, purpose: PasswordTokenPurpose): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await tx.passwordToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.passwordToken.create({
      data: {
        userId,
        purpose,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + LIFETIME_MS[purpose]),
      },
    });
    return token;
  }

  /** Consumes a valid token inside the caller's transaction; returns its user, or null. */
  async consume(
    tx: Tx,
    token: string,
  ): Promise<{ userId: string; purpose: PasswordTokenPurpose } | null> {
    const row = await tx.passwordToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!row || row.usedAt || row.expiresAt <= new Date()) return null;
    const { count } = await tx.passwordToken.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (count !== 1) return null;
    await tx.passwordToken.updateMany({
      where: { userId: row.userId, usedAt: null },
      data: { usedAt: new Date() },
    });
    return { userId: row.userId, purpose: row.purpose };
  }
}
