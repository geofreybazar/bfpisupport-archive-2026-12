import { Injectable } from '@nestjs/common';
import type { OfficeLevel } from '@isupport/shared';
import { PrismaService, type Tx } from '../../../prisma/prisma.service.js';

const officeSelect = {
  id: true,
  code: true,
  name: true,
  level: true,
  parentId: true,
  path: true,
  isActive: true,
  deactivatedAt: true,
} as const;

@Injectable()
export class OfficesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Every office in the subtree rooted at `path` (index: path text_pattern_ops). */
  listSubtree(path: string) {
    return this.prisma.office.findMany({
      where: { path: { startsWith: path } },
      select: officeSelect,
      orderBy: [{ path: 'asc' }],
    });
  }

  findById(id: number, tx: Tx | PrismaService = this.prisma) {
    return tx.office.findUnique({ where: { id }, select: officeSelect });
  }

  async create(
    tx: Tx,
    data: { code: string; name: string; level: OfficeLevel; parentId: number | null },
    parentPath: string | null,
  ) {
    const office = await tx.office.create({
      data: {
        code: data.code,
        name: data.name,
        level: data.level,
        parentId: data.parentId,
        path: '',
      },
    });
    return tx.office.update({
      where: { id: office.id },
      data: { path: `${parentPath ?? '/'}${office.id}/` },
      select: officeSelect,
    });
  }

  update(
    tx: Tx,
    id: number,
    data: { name?: string; isActive?: boolean; deactivatedAt?: Date | null },
  ) {
    return tx.office.update({ where: { id }, data, select: officeSelect });
  }

  /** Moves a subtree: reparents the root and rewrites every descendant path in one statement. */
  async move(
    tx: Tx,
    id: number,
    parentId: number,
    oldPath: string,
    newPath: string,
  ): Promise<void> {
    await tx.office.update({ where: { id }, data: { parentId } });
    await tx.$executeRaw`
      UPDATE "Office" SET "path" = ${newPath} || substr("path", ${oldPath.length + 1}), "updatedAt" = now()
      WHERE "path" LIKE ${`${oldPath}%`}`;
  }

  countActiveDependants(id: number) {
    return Promise.all([
      this.prisma.office.count({ where: { parentId: id, isActive: true } }),
      this.prisma.user.count({ where: { officeId: id, status: 'ACTIVE' } }),
    ]).then(([activeChildren, activeUsers]) => ({ activeChildren, activeUsers }));
  }

  hasNhq() {
    return this.prisma.office.count({ where: { level: 'NHQ' } }).then((n) => n > 0);
  }

  listUnits(officeId: number) {
    return this.prisma.unit.findMany({ where: { officeId }, orderBy: { name: 'asc' } });
  }

  findUnit(id: number) {
    return this.prisma.unit.findUnique({
      where: { id },
      include: { office: { select: { path: true } } },
    });
  }

  createUnit(tx: Tx, officeId: number, name: string) {
    return tx.unit.create({ data: { officeId, name } });
  }

  updateUnit(
    tx: Tx,
    id: number,
    data: { name?: string; isActive?: boolean; deactivatedAt?: Date | null },
  ) {
    return tx.unit.update({ where: { id }, data });
  }
}
