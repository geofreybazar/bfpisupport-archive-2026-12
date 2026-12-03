import { createHash } from 'node:crypto';
import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { logger } from '../../common/logging/logger.js';
import { env } from '../../config/env.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface JobDefinition {
  name: string;
  /** How often the in-process scheduler runs it. */
  everyMs: number;
  /** `now` is injectable so tests and `jobs:run --now=+8d` can move time (quickstart V7). */
  run(now: Date): Promise<void>;
}

export const lockKey = (name: string): bigint =>
  BigInt.asIntN(
    64,
    BigInt(`0x${createHash('sha256').update(`job:${name}`).digest('hex').slice(0, 16)}`),
  );

/**
 * Runs scheduled jobs in this process (R-02, ADR-002). A transaction-scoped advisory lock stops two
 * instances running the same job at once; jobs claim individual rows with FOR UPDATE SKIP LOCKED.
 */
@Injectable()
export class JobRunner implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly jobs = new Map<string, JobDefinition>();
  private readonly timers: NodeJS.Timeout[] = [];

  constructor(private readonly prisma: PrismaService) {}

  register(job: JobDefinition): void {
    if (this.jobs.has(job.name)) throw new Error(`Job ${job.name} registered twice`);
    this.jobs.set(job.name, job);
  }

  names(): string[] {
    return [...this.jobs.keys()];
  }

  /**
   * Runs one job now. Returns false when another runner holds its lock. The lock is transaction-scoped
   * and held by one connection for the whole run, so it is always released (a session lock taken and
   * released through the pool could land on different connections and leak).
   */
  async run(name: string, now = new Date()): Promise<boolean> {
    const job = this.jobs.get(name);
    if (!job) throw new Error(`Unknown job ${name}. Known: ${this.names().join(', ') || 'none'}`);
    return this.prisma.$transaction(
      async (tx) => {
        const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(${lockKey(name)}) AS locked`;
        if (!locked) return false;
        // The job does its own work on other connections; this one only holds the lock.
        await job.run(now);
        return true;
      },
      { timeout: 10 * 60_000, maxWait: 10_000 },
    );
  }

  onApplicationBootstrap(): void {
    if (env().NODE_ENV === 'test' || process.env['JOBS_DISABLED'] === '1') return;
    for (const job of this.jobs.values()) {
      const timer = setInterval(() => {
        this.run(job.name).catch((error: unknown) =>
          logger.error('job failed', { job: job.name, error }),
        );
      }, job.everyMs);
      timer.unref();
      this.timers.push(timer);
    }
  }

  onModuleDestroy(): void {
    for (const t of this.timers) clearInterval(t);
  }
}

/** Parses `--now=+8d`, `--now=-2h` or an ISO date into an instant relative to `base`. */
export function parseNow(arg: string | undefined, base = new Date()): Date {
  if (!arg) return base;
  const rel = /^([+-])(\d+)([dhm])$/.exec(arg);
  if (rel) {
    const unit = { d: 86_400_000, h: 3_600_000, m: 60_000 }[rel[3] as 'd' | 'h' | 'm'];
    const sign = rel[1] === '-' ? -1 : 1;
    return new Date(base.getTime() + sign * Number(rel[2]) * unit);
  }
  const date = new Date(arg);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid --now value: ${arg}`);
  return date;
}
