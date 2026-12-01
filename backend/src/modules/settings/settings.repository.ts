import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, type Tx } from '../../prisma/prisma.service.js';

@Injectable()
export class SettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<{ key: string; value: Prisma.JsonValue }[]> {
    return this.prisma.setting.findMany({ select: { key: true, value: true } });
  }

  upsert(tx: Tx, key: string, value: Prisma.InputJsonValue, updatedById: string): Promise<unknown> {
    return tx.setting.upsert({
      where: { key },
      create: { key, value, updatedById },
      update: { value, updatedById },
    });
  }
}
