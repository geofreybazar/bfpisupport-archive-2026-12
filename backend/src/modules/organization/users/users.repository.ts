import { Injectable } from '@nestjs/common';
import type { Role } from '@isupport/shared';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService, type Tx } from '../../../prisma/prisma.service.js';

export const userSelect = {
  id: true,
  email: true,
  firstName: true,
  middleName: true,
  lastName: true,
  rankOrPosition: true,
  officeId: true,
  unitId: true,
  contactNumber: true,
  status: true,
  deactivatedAt: true,
  createdAt: true,
  office: { select: { id: true, name: true, code: true, path: true } },
  roles: { select: { role: true } },
  credential: { select: { lockedUntil: true, mfaEnabledAt: true, mustChangePassword: true } },
} as const;

export type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(scopePath: string, q: string | undefined, page: number, pageSize: number) {
    const where: Prisma.UserWhereInput = {
      office: { path: { startsWith: scopePath } },
      ...(q && {
        OR: [
          { email: { contains: q, mode: 'insensitive' } },
          { lastName: { contains: q, mode: 'insensitive' } },
          { firstName: { contains: q, mode: 'insensitive' } },
        ],
      }),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: userSelect,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total };
  }

  findById(id: string, tx: Tx | PrismaService = this.prisma) {
    return tx.user.findUnique({ where: { id }, select: userSelect });
  }

  findOffice(id: number) {
    return this.prisma.office.findUnique({
      where: { id },
      select: { id: true, path: true, isActive: true },
    });
  }

  findUnit(id: number) {
    return this.prisma.unit.findUnique({
      where: { id },
      select: { officeId: true, isActive: true },
    });
  }

  create(
    tx: Tx,
    data: {
      email: string;
      firstName: string;
      middleName: string | null;
      lastName: string;
      rankOrPosition: string;
      officeId: number;
      unitId: number | null;
      contactNumber: string | null;
      roles: Role[];
      passwordHash: string;
    },
  ) {
    const { roles, passwordHash, ...fields } = data;
    return tx.user.create({
      data: {
        ...fields,
        credential: { create: { passwordHash, mustChangePassword: true } },
        roles: { create: roles.map((role) => ({ role })) },
      },
      select: userSelect,
    });
  }

  update(tx: Tx, id: string, data: Prisma.UserUncheckedUpdateInput) {
    return tx.user.update({ where: { id }, data, select: userSelect });
  }

  async setRoles(tx: Tx, id: string, roles: Role[]): Promise<void> {
    await tx.userRole.deleteMany({ where: { userId: id, role: { notIn: roles } } });
    await tx.userRole.createMany({
      data: roles.map((role) => ({ userId: id, role })),
      skipDuplicates: true,
    });
  }

  updateCredential(tx: Tx, userId: string, data: Prisma.CredentialUpdateInput) {
    return tx.credential.update({ where: { userId }, data });
  }

  deleteRecoveryCodes(tx: Tx, userId: string) {
    return tx.mfaRecoveryCode.deleteMany({ where: { userId } });
  }
}
