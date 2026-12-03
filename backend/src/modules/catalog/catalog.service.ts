import { Injectable } from '@nestjs/common';
import type { CategoryInput, SystemInput, TeamInput } from '@isupport/shared';
import { ApiError, notFound } from '../../common/errors/api-error.js';
import type { Actor } from '../../common/security/actor.js';
import type { AuditContext } from '../../common/security/audit-context.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { auditChanges, auditSnapshot, recordAudit } from '../audit/audit.writer.js';
import { isInScope } from '../organization/domain/office-scope.js';

const invalid = (path: string, message: string) =>
  new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
    fields: [{ path, code: 'invalid', message }],
  });

const TEAM_FIELDS = ['name', 'officeId', 'tier', 'leadUserId', 'isActive'] as const;
const SYSTEM_FIELDS = [
  'name',
  'description',
  'ownerOfficeId',
  'defaultTeamId',
  'isActive',
] as const;
const CATEGORY_FIELDS = [
  'name',
  'description',
  'handlingType',
  'descriptionPrompt',
  'isComplaint',
  'sortOrder',
  'isActive',
] as const;

/**
 * Teams, systems and categories (FR-002, FR-067). These are Bureau-wide reference data; teams and systems
 * must reference offices within the admin's scope.
 * shortcut: the three resources share one service (~250 lines); split per resource if it grows.
 */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  private async officeInScope(actor: Actor, officeId: number, path: string): Promise<void> {
    const office = await this.prisma.office.findUnique({
      where: { id: officeId },
      select: { path: true, isActive: true },
    });
    if (!office || !isInScope(actor, office.path) || !office.isActive)
      throw invalid(path, 'Choose an active office within your scope.');
  }

  // ── Forms (any signed-in user) ─────────────────────────────────────────────
  activeCategories() {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        description: true,
        handlingType: true,
        descriptionPrompt: true,
        isComplaint: true,
      },
    });
  }

  activeSystems() {
    return this.prisma.informationSystem.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, description: true },
    });
  }

  // ── Teams ─────────────────────────────────────────────────────────────────
  listTeams() {
    return this.prisma.supportTeam.findMany({
      orderBy: { name: 'asc' },
      include: {
        office: { select: { id: true, name: true } },
        lead: { select: { id: true, firstName: true, lastName: true } },
        members: {
          select: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                rankOrPosition: true,
                roles: { select: { role: true } },
              },
            },
          },
        },
      },
    });
  }

  private async getTeam(id: number) {
    const team = await this.prisma.supportTeam.findUnique({
      where: { id },
      include: { members: true },
    });
    if (!team) throw notFound();
    return team;
  }

  /** The lead must be a member who holds TEAM_LEAD (DM:SupportTeam.leadUserId). */
  private async checkLead(teamId: number | null, leadUserId: string | null): Promise<void> {
    if (!leadUserId) return;
    const lead = await this.prisma.user.findUnique({
      where: { id: leadUserId },
      select: {
        status: true,
        roles: { select: { role: true } },
        teams: { select: { teamId: true } },
      },
    });
    const isLead = lead?.roles.some((r) => r.role === 'TEAM_LEAD');
    const isMember = teamId !== null && lead?.teams.some((t) => t.teamId === teamId);
    if (!lead || lead.status !== 'ACTIVE' || !isLead || !isMember) {
      throw invalid(
        'leadUserId',
        'The Team Lead must be an active member who holds the Team Lead role.',
      );
    }
  }

  async createTeam(actor: Actor, ctx: AuditContext, input: TeamInput) {
    await this.officeInScope(actor, input.officeId, 'officeId');
    if (input.leadUserId)
      throw invalid('leadUserId', 'Add members first, then choose the Team Lead.');
    return this.prisma.$transaction(async (tx) => {
      const team = await tx.supportTeam.create({
        data: { name: input.name, officeId: input.officeId, tier: input.tier },
      });
      await recordAudit(tx, {
        ...ctx,
        action: 'TEAM_CREATED',
        targetType: 'SupportTeam',
        targetId: String(team.id),
        officeId: team.officeId,
        after: auditSnapshot(team, TEAM_FIELDS),
      });
      return team;
    });
  }

  async updateTeam(actor: Actor, ctx: AuditContext, id: number, input: TeamInput) {
    const before = await this.getTeam(id);
    await this.officeInScope(actor, input.officeId, 'officeId');
    await this.checkLead(id, input.leadUserId);
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.supportTeam.update({
        where: { id },
        data: {
          name: input.name,
          officeId: input.officeId,
          tier: input.tier,
          leadUserId: input.leadUserId,
        },
      });
      await recordAudit(tx, {
        ...ctx,
        action: 'TEAM_UPDATED',
        targetType: 'SupportTeam',
        targetId: String(id),
        officeId: after.officeId,
        ...auditChanges(before, after, TEAM_FIELDS),
      });
      return after;
    });
  }

  /** Replaces the member list. Members must hold SUPPORT_AGENT or TEAM_LEAD (DM:TeamMember). */
  async setMembers(actor: Actor, ctx: AuditContext, id: number, userIds: string[]) {
    const team = await this.getTeam(id);
    await this.officeInScope(actor, team.officeId, 'id');
    const unique = [...new Set(userIds)];
    const eligible = await this.prisma.user.count({
      where: {
        id: { in: unique },
        status: 'ACTIVE',
        roles: { some: { role: { in: ['SUPPORT_AGENT', 'TEAM_LEAD'] } } },
      },
    });
    if (eligible !== unique.length)
      throw invalid('userIds', 'Members must be active Support Agents or Team Leads.');
    if (team.leadUserId && !unique.includes(team.leadUserId))
      throw invalid('userIds', 'Keep the Team Lead in the team, or choose another lead first.');
    return this.prisma.$transaction(async (tx) => {
      await tx.teamMember.deleteMany({ where: { teamId: id, userId: { notIn: unique } } });
      await tx.teamMember.createMany({
        data: unique.map((userId) => ({ teamId: id, userId })),
        skipDuplicates: true,
      });
      await recordAudit(tx, {
        ...ctx,
        action: 'TEAM_MEMBERS_CHANGED',
        targetType: 'SupportTeam',
        targetId: String(id),
        officeId: team.officeId,
        before: {
          members: team.members
            .map((m) => m.userId)
            .sort()
            .join(','),
        },
        after: { members: [...unique].sort().join(',') },
      });
      return { teamId: id, userIds: unique };
    });
  }

  async deactivateTeam(actor: Actor, ctx: AuditContext, id: number) {
    const before = await this.getTeam(id);
    await this.officeInScope(actor, before.officeId, 'id');
    const routed = await this.prisma.informationSystem.count({
      where: { defaultTeamId: id, isActive: true },
    });
    if (routed)
      throw new ApiError(
        'CONFLICT',
        `Choose another default team for its ${routed} systems first.`,
      );
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.supportTeam.update({
        where: { id },
        data: { isActive: false, deactivatedAt: new Date() },
      });
      await recordAudit(tx, {
        ...ctx,
        action: 'TEAM_DEACTIVATED',
        targetType: 'SupportTeam',
        targetId: String(id),
        officeId: after.officeId,
        ...auditChanges(before, after, TEAM_FIELDS),
      });
      return after;
    });
  }

  // ── Systems ───────────────────────────────────────────────────────────────
  listSystems() {
    return this.prisma.informationSystem.findMany({
      orderBy: { name: 'asc' },
      include: {
        ownerOffice: { select: { id: true, name: true } },
        defaultTeam: { select: { id: true, name: true } },
      },
    });
  }

  private async checkSystemRefs(actor: Actor, input: SystemInput): Promise<void> {
    await this.officeInScope(actor, input.ownerOfficeId, 'ownerOfficeId');
    if (input.defaultTeamId !== null) {
      const team = await this.prisma.supportTeam.findUnique({
        where: { id: input.defaultTeamId },
        select: { isActive: true },
      });
      if (!team?.isActive)
        throw invalid(
          'defaultTeamId',
          'Choose an active team, or leave it empty to route to Triage.',
        );
    }
  }

  async saveSystem(actor: Actor, ctx: AuditContext, id: number | null, input: SystemInput) {
    await this.checkSystemRefs(actor, input);
    const before =
      id === null ? null : await this.prisma.informationSystem.findUnique({ where: { id } });
    if (id !== null && !before) throw notFound();
    const data = {
      name: input.name,
      description: input.description,
      ownerOfficeId: input.ownerOfficeId,
      defaultTeamId: input.defaultTeamId,
      isActive: input.isActive,
      deactivatedAt: input.isActive ? null : (before?.deactivatedAt ?? new Date()),
    };
    return this.prisma.$transaction(async (tx) => {
      const after = before
        ? await tx.informationSystem.update({ where: { id: before.id }, data })
        : await tx.informationSystem.create({ data });
      const action = !before
        ? 'SYSTEM_CREATED'
        : !input.isActive && before.isActive
          ? 'SYSTEM_DEACTIVATED'
          : 'SYSTEM_UPDATED';
      await recordAudit(tx, {
        ...ctx,
        action,
        targetType: 'InformationSystem',
        targetId: String(after.id),
        officeId: after.ownerOfficeId,
        ...(before
          ? auditChanges(before, after, SYSTEM_FIELDS)
          : { after: auditSnapshot(after, SYSTEM_FIELDS) }),
      });
      return after;
    });
  }

  async deactivateSystem(actor: Actor, ctx: AuditContext, id: number) {
    const s = await this.prisma.informationSystem.findUnique({ where: { id } });
    if (!s) throw notFound();
    return this.saveSystem(actor, ctx, id, { ...s, isActive: false });
  }

  // ── Categories ────────────────────────────────────────────────────────────
  listCategories() {
    return this.prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  }

  async saveCategory(ctx: AuditContext, id: number | null, input: CategoryInput) {
    const before = id === null ? null : await this.prisma.category.findUnique({ where: { id } });
    if (id !== null && !before) throw notFound();
    const data = {
      ...input,
      deactivatedAt: input.isActive ? null : (before?.deactivatedAt ?? new Date()),
    };
    return this.prisma.$transaction(async (tx) => {
      const after = before
        ? await tx.category.update({ where: { id: before.id }, data })
        : await tx.category.create({ data });
      const action = !before
        ? 'CATEGORY_CREATED'
        : !input.isActive && before.isActive
          ? 'CATEGORY_DEACTIVATED'
          : 'CATEGORY_UPDATED';
      await recordAudit(tx, {
        ...ctx,
        action,
        targetType: 'Category',
        targetId: String(after.id),
        ...(before
          ? auditChanges(before, after, CATEGORY_FIELDS)
          : { after: auditSnapshot(after, CATEGORY_FIELDS) }),
      });
      return after;
    });
  }

  async deactivateCategory(ctx: AuditContext, id: number) {
    const c = await this.prisma.category.findUnique({ where: { id } });
    if (!c) throw notFound();
    const { id: _id, createdAt: _c, updatedAt: _u, deactivatedAt: _d, ...input } = c;
    return this.saveCategory(ctx, id, { ...input, isActive: false });
  }
}
