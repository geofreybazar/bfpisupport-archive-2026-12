import { Injectable } from '@nestjs/common';
import { permissionsFor } from '@isupport/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import type { Actor } from '../../common/security/actor.js';

@Injectable()
export class ActorRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Loads the actor for a session, or null when the user is deactivated or the session family was
   * revoked (password change, deactivation, role or office change).
   */
  async load(userId: string, familyId: string): Promise<Actor | null> {
    const [user, liveSession] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          status: true,
          officeId: true,
          office: { select: { path: true } },
          roles: { select: { role: true } },
          credential: { select: { mustChangePassword: true, mfaEnabledAt: true } },
          teams: { where: { team: { isActive: true } }, select: { teamId: true } },
        },
      }),
      this.prisma.refreshToken.findFirst({
        where: { familyId, userId, revokedAt: null, familyExpiresAt: { gt: new Date() } },
        select: { id: true },
      }),
    ]);
    if (!user || user.status !== 'ACTIVE' || !liveSession) return null;

    const roles = user.roles.map((r) => r.role);
    return {
      userId,
      familyId,
      officeId: user.officeId,
      officePath: user.office.path,
      roles,
      permissions: permissionsFor(roles),
      teamIds: user.teams.map((t) => t.teamId),
      mustChangePassword: user.credential?.mustChangePassword ?? true,
      mfaEnrollmentRequired:
        roles.includes('ADMINISTRATOR') &&
        !user.credential?.mfaEnabledAt &&
        (await this.settings.get('security.mfaRequiredForAdmins')),
    };
  }
}
