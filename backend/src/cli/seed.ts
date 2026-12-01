import 'reflect-metadata';
import { PrismaPg } from '@prisma/adapter-pg';
import { ROLES, type OfficeLevel, type Role } from '@isupport/shared';
import bcrypt from 'bcrypt';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from '../config/env.js';

// Development and test seed (quickstart §4). Idempotent: upserts by office code and user email.
// shortcut: categories, systems and teams are added here when their models land (T057).
const DEV_PASSWORD = 'isupport dev password';

const OFFICES: { code: string; name: string; level: OfficeLevel; parent?: string }[] = [
  { code: 'NHQ', name: 'BFP National Headquarters', level: 'NHQ' },
  { code: 'R1', name: 'Regional Office 1', level: 'REGIONAL', parent: 'NHQ' },
  { code: 'R1-D1', name: 'District Office 1-A', level: 'DISTRICT_PROVINCIAL', parent: 'R1' },
  {
    code: 'R1-D1-S1',
    name: 'City Fire Station 1-A-1',
    level: 'CITY_MUNICIPAL_STATION',
    parent: 'R1-D1',
  },
  { code: 'R2', name: 'Regional Office 2', level: 'REGIONAL', parent: 'NHQ' },
  { code: 'R2-D1', name: 'District Office 2-A', level: 'DISTRICT_PROVINCIAL', parent: 'R2' },
  {
    code: 'R2-D1-S1',
    name: 'City Fire Station 2-A-1',
    level: 'CITY_MUNICIPAL_STATION',
    parent: 'R2-D1',
  },
];

const ROLE_SLUG: Record<Role, string> = {
  REQUESTER: 'requester',
  TRIAGE_OFFICER: 'triage',
  SUPPORT_AGENT: 'agent',
  TEAM_LEAD: 'lead',
  SYSTEM_OWNER: 'owner',
  ADMINISTRATOR: 'admin',
  MANAGEMENT: 'management',
  AUDITOR: 'auditor',
};

async function main(): Promise<void> {
  const config = env();
  if (config.NODE_ENV === 'production')
    throw new Error('The seed is for development and test only.');
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: config.DATABASE_URL }),
  });
  try {
    const paths = new Map<string, { id: number; path: string }>();
    for (const o of OFFICES) {
      const parent = o.parent ? paths.get(o.parent) : undefined;
      const office = await prisma.office.upsert({
        where: { code: o.code },
        create: {
          code: o.code,
          name: o.name,
          level: o.level,
          parentId: parent?.id ?? null,
          path: '',
        },
        update: { name: o.name },
      });
      const path = `${parent?.path ?? '/'}${office.id}/`;
      await prisma.office.update({ where: { id: office.id }, data: { path } });
      paths.set(o.code, { id: office.id, path });
    }

    const passwordHash = await bcrypt.hash(DEV_PASSWORD, 12);
    // NHQ users: role.test@…; region 2 users: role.region2.test@… (quickstart V5 uses triage.region2).
    const homes = [
      { office: 'NHQ', suffix: '' },
      { office: 'R1-D1-S1', suffix: '', onlyRequester: true },
      { office: 'R2', suffix: '.region2' },
    ];
    for (const home of homes) {
      for (const role of ROLES) {
        if (home.onlyRequester && role !== 'REQUESTER') continue;
        const local = home.onlyRequester ? 'station.requester' : `${ROLE_SLUG[role]}${home.suffix}`;
        const email = `${local}.test@isupport.local`;
        const roles = [...new Set<Role>(['REQUESTER', role])];
        await prisma.user.upsert({
          where: { email },
          create: {
            email,
            firstName: ROLE_SLUG[role].replace(/^./, (c) => c.toUpperCase()),
            lastName: home.suffix ? 'Region 2' : home.office === 'NHQ' ? 'NHQ' : 'Station',
            rankOrPosition: 'FO2',
            officeId: paths.get(home.office)!.id,
            credential: { create: { passwordHash, mustChangePassword: false } },
            roles: { create: roles.map((r) => ({ role: r })) },
          },
          update: {},
        });
      }
    }
    process.stdout.write(
      `Seeded ${OFFICES.length} offices and users. Dev password: "${DEV_PASSWORD}"\n`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
