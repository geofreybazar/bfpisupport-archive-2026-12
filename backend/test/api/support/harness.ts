import type { INestApplication } from '@nestjs/common';
import type { Role } from '@isupport/shared';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { createApp } from '../../../src/app.factory.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';

export const TEST_PASSWORD = 'correct horse battery';
// Hashed once at a low cost so factories stay fast; production uses cost 12.
const TEST_HASH = bcrypt.hashSync(TEST_PASSWORD, 4);

export interface Harness {
  app: INestApplication;
  prisma: PrismaService;
  origin: string;
}

/** Boots the real app (same guards, pipes and filters as production) against the _test database. */
export async function startHarness(): Promise<Harness> {
  const app = await createApp();
  await app.init();
  const prisma = app.get(PrismaService);
  await truncateAll(prisma);
  // Admins need MFA by default (FR-065b); suites opt back in. Written before the app first reads settings.
  await prisma.setting.create({ data: { key: 'security.mfaRequiredForAdmins', value: false } });
  return { app, prisma, origin: process.env['APP_ORIGIN'] ?? 'http://localhost:5173' };
}

export async function truncateAll(prisma: PrismaService): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) {
    const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
    await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
  }
}

let officeSeq = 0;

/** Creates an office under `parent` (or a root NHQ) with a correct materialised path. */
export async function createOffice(
  prisma: PrismaService,
  parent?: { id: number; path: string; level: string },
  name?: string,
) {
  const levels = ['NHQ', 'REGIONAL', 'DISTRICT_PROVINCIAL', 'CITY_MUNICIPAL_STATION'] as const;
  const level = parent
    ? levels[levels.indexOf(parent.level as (typeof levels)[number]) + 1]!
    : 'NHQ';
  officeSeq += 1;
  const office = await prisma.office.create({
    data: {
      code: `T${officeSeq}`,
      name: name ?? `Office ${officeSeq}`,
      level,
      parentId: parent?.id ?? null,
      path: '',
    },
  });
  return prisma.office.update({
    where: { id: office.id },
    data: { path: `${parent?.path ?? '/'}${office.id}/` },
  });
}

let userSeq = 0;

export async function createUser(
  prisma: PrismaService,
  officeId: number,
  roles: Role[] = [],
  opts: { mustChangePassword?: boolean; email?: string } = {},
) {
  userSeq += 1;
  const allRoles = [...new Set<Role>(['REQUESTER', ...roles])];
  return prisma.user.create({
    data: {
      email: opts.email ?? `user${userSeq}.test@isupport.local`,
      firstName: 'Test',
      lastName: `User${userSeq}`,
      rankOrPosition: 'FO1',
      officeId,
      credential: {
        create: { passwordHash: TEST_HASH, mustChangePassword: opts.mustChangePassword ?? false },
      },
      roles: { create: allRoles.map((role) => ({ role })) },
    },
  });
}

/** A supertest agent that keeps cookies and sends the CSRF header and Origin on every request. */
export class Client {
  readonly agent: ReturnType<typeof request.agent>;
  private csrf = '';

  constructor(private readonly h: Harness) {
    this.agent = request.agent(h.app.getHttpServer());
  }

  async init(): Promise<this> {
    const res = await this.agent.get('/api/v1/auth/csrf');
    this.captureCsrf(res.headers['set-cookie']);
    return this;
  }

  get(path: string) {
    return this.agent.get(`/api/v1${path}`);
  }

  async send(method: 'post' | 'put' | 'patch' | 'delete', path: string, body?: object) {
    const res = await this.agent[method](`/api/v1${path}`)
      .set('Origin', this.h.origin)
      .set('X-CSRF-Token', this.csrf)
      .send(body ?? {});
    this.captureCsrf(res.headers['set-cookie']);
    return res;
  }

  post(path: string, body?: object) {
    return this.send('post', path, body);
  }

  private captureCsrf(cookies: unknown): void {
    const list = Array.isArray(cookies) ? (cookies as string[]) : [];
    const csrf = list.find((c) => c.startsWith('csrf_token='));
    if (csrf) this.csrf = csrf.split(';')[0]!.slice('csrf_token='.length);
  }
}

/** Signs in as a user and returns a client holding the session cookies. */
export async function signInAs(
  h: Harness,
  email: string,
  password = TEST_PASSWORD,
): Promise<Client> {
  const client = await new Client(h).init();
  const res = await client.post('/auth/sign-in', { email, password });
  if (res.status !== 200 || res.body.mfaRequired)
    throw new Error(`sign-in failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return client;
}
