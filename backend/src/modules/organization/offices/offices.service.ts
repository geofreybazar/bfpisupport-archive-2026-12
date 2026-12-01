import { Injectable } from '@nestjs/common';
import type { OfficeLevel } from '@isupport/shared';
import { ApiError, notFound } from '../../../common/errors/api-error.js';
import type { Actor } from '../../../common/security/actor.js';
import type { AuditContext } from '../../../common/security/audit-context.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { auditChanges, auditSnapshot, recordAudit } from '../../audit/audit.writer.js';
import { checkDeactivation, checkPlacement } from '../domain/office-hierarchy.js';
import { isInScope } from '../domain/office-scope.js';
import { OfficesRepository } from './offices.repository.js';

const AUDIT_FIELDS = ['code', 'name', 'level', 'parentId', 'path', 'isActive'] as const;
const invalid = (path: string, message: string) =>
  new ApiError('VALIDATION_FAILED', 'Some fields need attention.', {
    fields: [{ path, code: 'invalid', message }],
  });

/** Office hierarchy administration within the admin's subtree (FR-062, FR-063, US6 scenario 3). */
@Injectable()
export class OfficesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repo: OfficesRepository,
  ) {}

  list(actor: Actor) {
    return this.repo.listSubtree(actor.officePath);
  }

  /** The office, or 404 when it does not exist or is outside the actor's scope. */
  async get(actor: Actor, id: number) {
    const office = await this.repo.findById(id);
    if (!office || !isInScope(actor, office.path)) throw notFound();
    return office;
  }

  async create(
    actor: Actor,
    ctx: AuditContext,
    input: { code: string; name: string; level: OfficeLevel; parentId: number | null },
  ) {
    const parent = input.parentId === null ? null : await this.get(actor, input.parentId);
    if (!parent && (await this.repo.hasNhq())) throw invalid('parentId', 'Choose a parent office.');
    const problem = checkPlacement(input.level, parent?.level ?? null);
    if (problem) throw invalid('level', problem);

    return this.prisma.$transaction(async (tx) => {
      const office = await this.repo.create(tx, input, parent?.path ?? null);
      await recordAudit(tx, {
        ...ctx,
        action: 'OFFICE_CREATED',
        targetType: 'Office',
        targetId: String(office.id),
        officeId: office.id,
        after: auditSnapshot(office, AUDIT_FIELDS),
      });
      return office;
    });
  }

  async rename(actor: Actor, ctx: AuditContext, id: number, name: string) {
    const before = await this.get(actor, id);
    return this.prisma.$transaction(async (tx) => {
      const after = await this.repo.update(tx, id, { name });
      await recordAudit(tx, {
        ...ctx,
        action: 'OFFICE_UPDATED',
        targetType: 'Office',
        targetId: String(id),
        officeId: id,
        ...auditChanges(before, after, AUDIT_FIELDS),
      });
      return after;
    });
  }

  /** Moves the subtree under a new parent; scope for everything beneath follows (ADR-003). */
  async move(actor: Actor, ctx: AuditContext, id: number, parentId: number) {
    const office = await this.get(actor, id);
    const parent = await this.get(actor, parentId);
    if (office.path === actor.officePath)
      throw invalid('parentId', 'You cannot move your own office.');
    if (parent.path.startsWith(office.path))
      throw invalid('parentId', 'An office cannot move under itself.');
    const problem = checkPlacement(office.level, parent.level);
    if (problem) throw invalid('parentId', problem);

    const newPath = `${parent.path}${office.id}/`;
    return this.prisma.$transaction(async (tx) => {
      await this.repo.move(tx, id, parentId, office.path, newPath);
      const after = (await this.repo.findById(id, tx))!;
      await recordAudit(tx, {
        ...ctx,
        action: 'OFFICE_MOVED',
        targetType: 'Office',
        targetId: String(id),
        officeId: id,
        ...auditChanges(office, after, AUDIT_FIELDS),
      });
      return after;
    });
  }

  async deactivate(actor: Actor, ctx: AuditContext, id: number) {
    const office = await this.get(actor, id);
    if (office.path === actor.officePath)
      throw invalid('id', 'You cannot deactivate your own office.');
    const problem = checkDeactivation(await this.repo.countActiveDependants(id));
    if (problem) throw new ApiError('CONFLICT', problem);
    return this.prisma.$transaction(async (tx) => {
      const after = await this.repo.update(tx, id, { isActive: false, deactivatedAt: new Date() });
      await recordAudit(tx, {
        ...ctx,
        action: 'OFFICE_DEACTIVATED',
        targetType: 'Office',
        targetId: String(id),
        officeId: id,
        ...auditChanges(office, after, AUDIT_FIELDS),
      });
      return after;
    });
  }

  async listUnits(actor: Actor, officeId: number) {
    await this.get(actor, officeId);
    return this.repo.listUnits(officeId);
  }

  async createUnit(actor: Actor, ctx: AuditContext, officeId: number, name: string) {
    await this.get(actor, officeId);
    return this.prisma.$transaction(async (tx) => {
      const unit = await this.repo.createUnit(tx, officeId, name);
      await recordAudit(tx, {
        ...ctx,
        action: 'UNIT_CREATED',
        targetType: 'Unit',
        targetId: String(unit.id),
        officeId,
        after: auditSnapshot(unit, ['name', 'officeId']),
      });
      return unit;
    });
  }

  async updateUnit(
    actor: Actor,
    ctx: AuditContext,
    id: number,
    input: { name?: string; isActive?: boolean },
  ) {
    const unit = await this.repo.findUnit(id);
    if (!unit || !isInScope(actor, unit.office.path)) throw notFound();
    return this.prisma.$transaction(async (tx) => {
      const after = await this.repo.updateUnit(tx, id, {
        ...input,
        ...(input.isActive === false && { deactivatedAt: new Date() }),
        ...(input.isActive === true && { deactivatedAt: null }),
      });
      await recordAudit(tx, {
        ...ctx,
        action: input.isActive === false ? 'UNIT_DEACTIVATED' : 'UNIT_UPDATED',
        targetType: 'Unit',
        targetId: String(id),
        officeId: unit.officeId,
        ...auditChanges(unit, after, ['name', 'isActive']),
      });
      return after;
    });
  }
}
