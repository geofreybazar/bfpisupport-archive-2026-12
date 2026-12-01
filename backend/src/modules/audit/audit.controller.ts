import { Controller, Get, Param } from '@nestjs/common';
import type { Permission } from '@isupport/shared';
import { CurrentUser, RequirePermission } from '../../common/decorators/auth.decorators.js';
import { notFound } from '../../common/errors/api-error.js';
import type { Actor } from '../../common/security/actor.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { isInScope } from '../organization/domain/office-scope.js';

type ScopeLookup = (prisma: PrismaService, id: string) => Promise<string | null | undefined>;
const num = (id: string) => (/^\d+$/.test(id) ? Number(id) : -1);

// Resource → audit targetType, required permission, and the office path that scopes it
// (null = Bureau-wide reference data; undefined = record not found).
const RESOURCES: Record<
  string,
  { targetType: string; permission: Permission; officePath: ScopeLookup }
> = {
  users: {
    targetType: 'User',
    permission: 'admin.users',
    officePath: (p, id) =>
      /^[0-9a-f-]{36}$/i.test(id)
        ? p.user
            .findUnique({ where: { id }, select: { office: { select: { path: true } } } })
            .then((u) => u?.office.path)
        : Promise.resolve(undefined),
  },
  offices: {
    targetType: 'Office',
    permission: 'admin.offices',
    officePath: (p, id) =>
      p.office.findUnique({ where: { id: num(id) }, select: { path: true } }).then((o) => o?.path),
  },
  units: {
    targetType: 'Unit',
    permission: 'admin.offices',
    officePath: (p, id) =>
      p.unit
        .findUnique({ where: { id: num(id) }, select: { office: { select: { path: true } } } })
        .then((u) => u?.office.path),
  },
  teams: {
    targetType: 'SupportTeam',
    permission: 'admin.teams',
    officePath: (p, id) =>
      p.supportTeam
        .findUnique({ where: { id: num(id) }, select: { office: { select: { path: true } } } })
        .then((t) => t?.office.path),
  },
  systems: {
    targetType: 'InformationSystem',
    permission: 'admin.catalog',
    officePath: (p, id) =>
      p.informationSystem
        .findUnique({ where: { id: num(id) }, select: { ownerOffice: { select: { path: true } } } })
        .then((s) => s?.ownerOffice.path),
  },
  categories: {
    targetType: 'Category',
    permission: 'admin.catalog',
    officePath: (p, id) =>
      p.category
        .findUnique({ where: { id: num(id) }, select: { id: true } })
        .then((c) => (c ? null : undefined)),
  },
  settings: {
    targetType: 'Setting',
    permission: 'admin.settings',
    officePath: () => Promise.resolve(null),
  },
};

/** "History" at the bottom of each admin detail page (T067, IA §4.4, FR-060). Out of scope → 404. */
@Controller('admin')
export class AdminAuditHistoryController {
  constructor(private readonly prisma: PrismaService) {}

  @RequirePermission(
    'admin.users',
    'admin.offices',
    'admin.teams',
    'admin.catalog',
    'admin.settings',
  )
  @Get(':resource/:id/audit')
  async history(
    @CurrentUser() actor: Actor,
    @Param('resource') resource: string,
    @Param('id') id: string,
  ) {
    const config = RESOURCES[resource];
    if (!config || id.length > 100 || !actor.permissions.has(config.permission)) throw notFound();
    const path = await config.officePath(this.prisma, id);
    if (path === undefined || (path !== null && !isInScope(actor, path))) throw notFound();

    const entries = await this.prisma.auditEntry.findMany({
      where: { targetType: config.targetType, targetId: id },
      orderBy: { occurredAt: 'desc' },
      take: 50,
      select: {
        id: true,
        occurredAt: true,
        actorId: true,
        action: true,
        before: true,
        after: true,
      },
    });
    return entries.map((e) => ({ ...e, id: String(e.id) }));
  }
}
