import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { CreateUserInput, Role, UpdateUserInput } from '@isupport/shared';
import { ApiError, notFound } from '../../../common/errors/api-error.js';
import type { Actor } from '../../../common/security/actor.js';
import type { AuditContext } from '../../../common/security/audit-context.js';
import { PrismaService, type Tx } from '../../../prisma/prisma.service.js';
import { auditChanges, auditSnapshot, recordAudit } from '../../audit/audit.writer.js';
import { AccountMailer } from '../../identity/account-mailer.js';
import { IdentityProvider } from '../../identity/identity-provider.js';
import { PasswordTokenService } from '../../identity/password-token.service.js';
import { SessionRepository } from '../../identity/session.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { isInScope } from '../domain/office-scope.js';
import { UsersRepository, type UserRow } from './users.repository.js';

const AUDIT_FIELDS = [
  'email',
  'firstName',
  'middleName',
  'lastName',
  'rankOrPosition',
  'officeId',
  'unitId',
  'contactNumber',
  'status',
] as const;
const invalid = (path: string, message: string) =>
  new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
    fields: [{ path, code: 'invalid', message }],
  });

/** The DTO admins see. Credentials are reduced to flags; hashes and secrets never leave the server. */
export function toUserDto(u: UserRow) {
  const { credential, office, roles, ...rest } = u;
  return {
    ...rest,
    office: { id: office.id, name: office.name, code: office.code },
    roles: roles.map((r) => r.role),
    locked: !!credential?.lockedUntil && credential.lockedUntil > new Date(),
    mfaEnabled: !!credential?.mfaEnabledAt,
    mustChangePassword: credential?.mustChangePassword ?? true,
  };
}

const withRequester = (roles: Role[]): Role[] => [...new Set<Role>(['REQUESTER', ...roles])];

/** Account administration within the admin's office subtree (FR-064–FR-066, US6). */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repo: UsersRepository,
    private readonly identity: IdentityProvider,
    private readonly tokens: PasswordTokenService,
    private readonly sessions: SessionRepository,
    private readonly mailer: AccountMailer,
    private readonly notifications: NotificationsService,
  ) {}

  async list(actor: Actor, q: string | undefined, page: number, pageSize: number) {
    const { items, total } = await this.repo.list(actor.officePath, q, page, pageSize);
    return { items: items.map(toUserDto), page, pageSize, total };
  }

  async get(actor: Actor, id: string): Promise<UserRow> {
    const user = await this.repo.findById(id);
    if (!user || !isInScope(actor, user.office.path)) throw notFound();
    return user;
  }

  /** Validates that the office is in scope and active, and that the unit belongs to it (DM:User.unitId). */
  private async checkPlacement(
    actor: Actor,
    officeId: number,
    unitId: number | null | undefined,
  ): Promise<void> {
    const office = await this.repo.findOffice(officeId);
    if (!office || !isInScope(actor, office.path))
      throw invalid('officeId', 'Choose an office within your scope.');
    if (!office.isActive) throw invalid('officeId', 'This office is inactive.');
    if (unitId) {
      const unit = await this.repo.findUnit(unitId);
      if (!unit || unit.officeId !== officeId || !unit.isActive)
        throw invalid('unitId', 'Choose a unit of this office.');
    }
  }

  async create(actor: Actor, ctx: AuditContext, input: CreateUserInput) {
    await this.checkPlacement(actor, input.officeId, input.unitId);
    // An unusable random password: the user sets their own through the INITIAL_SET link (R-19).
    const passwordHash = await this.identity.hashPassword(randomBytes(32).toString('base64url'));
    return this.prisma.$transaction(async (tx) => {
      const user = await this.repo.create(tx, {
        email: input.email,
        firstName: input.firstName,
        middleName: input.middleName ?? null,
        lastName: input.lastName,
        rankOrPosition: input.rankOrPosition,
        officeId: input.officeId,
        unitId: input.unitId ?? null,
        contactNumber: input.contactNumber ?? null,
        roles: withRequester(input.roles),
        passwordHash,
      });
      // The user sets their own password through an emailed link (R-19); reset-password with a
      // temporary password stays as the PO-5 fallback for people without email access.
      const token = await this.tokens.issue(tx, user.id, 'INITIAL_SET');
      await this.mailer.send(
        {
          toUserId: user.id,
          template: 'PASSWORD_SET_LINK',
          link: this.mailer.linkFor(`/reset-password/${token}`),
        },
        tx,
      );
      await recordAudit(tx, {
        ...ctx,
        action: 'USER_CREATED',
        targetType: 'User',
        targetId: user.id,
        officeId: user.officeId,
        after: {
          ...auditSnapshot(user, AUDIT_FIELDS),
          roles: withRequester(input.roles).join(','),
        },
      });
      return toUserDto(user);
    });
  }

  async update(actor: Actor, ctx: AuditContext, id: string, input: UpdateUserInput) {
    const before = await this.get(actor, id);
    await this.checkPlacement(actor, input.officeId, input.unitId);
    return this.prisma.$transaction(async (tx) => {
      const after = await this.repo.update(tx, id, {
        firstName: input.firstName,
        middleName: input.middleName ?? null,
        lastName: input.lastName,
        rankOrPosition: input.rankOrPosition,
        officeId: input.officeId,
        unitId: input.unitId ?? null,
        contactNumber: input.contactNumber ?? null,
      });
      // An office change changes scope: end sessions and flag open assignments (CHK022, edge case).
      if (before.officeId !== after.officeId) await this.endAccess(tx, ctx, id);
      await recordAudit(tx, {
        ...ctx,
        action: 'USER_UPDATED',
        targetType: 'User',
        targetId: id,
        officeId: after.officeId,
        ...auditChanges(before, after, AUDIT_FIELDS),
      });
      return toUserDto(after);
    });
  }

  async setRoles(actor: Actor, ctx: AuditContext, id: string, roles: Role[]) {
    const before = await this.get(actor, id);
    if (id === actor.userId && !roles.includes('ADMINISTRATOR')) {
      throw invalid('roles', 'You cannot remove your own Administrator role.');
    }
    const next = withRequester(roles);
    return this.prisma.$transaction(async (tx) => {
      await this.repo.setRoles(tx, id, next);
      await this.sessions.revokeAllForUser(tx, id);
      await recordAudit(tx, {
        ...ctx,
        action: 'USER_ROLES_CHANGED',
        targetType: 'User',
        targetId: id,
        officeId: before.officeId,
        before: {
          roles: before.roles
            .map((r) => r.role)
            .sort()
            .join(','),
        },
        after: { roles: [...next].sort().join(',') },
      });
      return toUserDto((await this.repo.findById(id, tx))!);
    });
  }

  async deactivate(actor: Actor, ctx: AuditContext, id: string) {
    const before = await this.get(actor, id);
    if (id === actor.userId) throw invalid('id', 'You cannot deactivate your own account.');
    if (before.status === 'DEACTIVATED') return toUserDto(before);
    return this.prisma.$transaction(async (tx) => {
      const after = await this.repo.update(tx, id, {
        status: 'DEACTIVATED',
        deactivatedAt: new Date(),
      });
      await this.endAccess(tx, ctx, id);
      // US6 scenario 2: their open tickets need a new owner; tell each affected team's lead.
      const open = await tx.ticket.findMany({
        where: { assigneeId: id, status: { notIn: ['CLOSED', 'REJECTED'] } },
        select: { team: { select: { leadUserId: true } } },
      });
      if (open.length) {
        await tx.ticket.updateMany({
          where: { assigneeId: id, status: { notIn: ['CLOSED', 'REJECTED'] } },
          data: { needsReassignment: true },
        });
        const leads = [
          ...new Set(open.map((t) => t.team?.leadUserId).filter((l): l is string => !!l)),
        ];
        await this.notifications.assignmentsNeedReassignment(tx, actor.userId, id, leads);
      }
      await recordAudit(tx, {
        ...ctx,
        action: 'USER_DEACTIVATED',
        targetType: 'User',
        targetId: id,
        officeId: after.officeId,
        ...auditChanges(before, after, AUDIT_FIELDS),
      });
      return toUserDto(after);
    });
  }

  async reactivate(actor: Actor, ctx: AuditContext, id: string) {
    const before = await this.get(actor, id);
    return this.prisma.$transaction(async (tx) => {
      const after = await this.repo.update(tx, id, { status: 'ACTIVE', deactivatedAt: null });
      await recordAudit(tx, {
        ...ctx,
        action: 'USER_REACTIVATED',
        targetType: 'User',
        targetId: id,
        officeId: after.officeId,
        ...auditChanges(before, after, AUDIT_FIELDS),
      });
      return toUserDto(after);
    });
  }

  /** Sets a temporary password, shown once, that must be changed at next sign-in (FR-065a, R-06). */
  async resetPassword(
    actor: Actor,
    ctx: AuditContext,
    id: string,
  ): Promise<{ temporaryPassword: string }> {
    const user = await this.get(actor, id);
    const temporaryPassword = randomBytes(12).toString('base64url');
    const passwordHash = await this.identity.hashPassword(temporaryPassword);
    await this.prisma.$transaction(async (tx) => {
      await this.repo.updateCredential(tx, id, {
        passwordHash,
        mustChangePassword: true,
        failedAttempts: 0,
        lockedUntil: null,
      });
      await this.sessions.revokeAllForUser(tx, id);
      await recordAudit(tx, {
        ...ctx,
        action: 'AUTH_PASSWORD_RESET',
        targetType: 'User',
        targetId: id,
        officeId: user.officeId,
      });
    });
    return { temporaryPassword };
  }

  async unlock(actor: Actor, ctx: AuditContext, id: string): Promise<void> {
    const user = await this.get(actor, id);
    await this.prisma.$transaction(async (tx) => {
      await this.repo.updateCredential(tx, id, { failedAttempts: 0, lockedUntil: null });
      await recordAudit(tx, {
        ...ctx,
        action: 'AUTH_UNLOCKED',
        targetType: 'User',
        targetId: id,
        officeId: user.officeId,
      });
    });
  }

  async resetMfa(actor: Actor, ctx: AuditContext, id: string): Promise<void> {
    const user = await this.get(actor, id);
    await this.prisma.$transaction(async (tx) => {
      await this.repo.updateCredential(tx, id, { mfaSecretEnc: null, mfaEnabledAt: null });
      await this.repo.deleteRecoveryCodes(tx, id);
      await this.sessions.revokeAllForUser(tx, id);
      await recordAudit(tx, {
        ...ctx,
        action: 'AUTH_MFA_RESET',
        targetType: 'User',
        targetId: id,
        officeId: user.officeId,
      });
    });
  }

  /** Ends sessions; open tickets are flagged for reassignment once tickets exist (T079 adds the flag). */
  private async endAccess(tx: Tx, ctx: AuditContext, userId: string): Promise<void> {
    await this.sessions.revokeAllForUser(tx, userId);
    await recordAudit(tx, {
      ...ctx,
      action: 'AUTH_SESSIONS_REVOKED',
      targetType: 'User',
      targetId: userId,
    });
  }
}
