import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';
import { env } from '../config/env.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: env().DATABASE_URL,
        // 30 connections serve 500 concurrent users; one process stays well under Postgres's 100.
        max: 30,
        // Parallel workers cost more than they save under many concurrent users (T142 load test).
        options: '-c max_parallel_workers_per_gather=0',
      }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

/** The transaction client handed to repositories and `recordAudit(tx, …)`. */
export type Tx = Prisma.TransactionClient;
