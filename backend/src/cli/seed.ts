import 'reflect-metadata';
import { PrismaPg } from '@prisma/adapter-pg';
import { ROLES, type HandlingType, type OfficeLevel, type Role } from '@isupport/shared';
import bcrypt from 'bcrypt';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from '../config/env.js';

// Development and test seed (quickstart §4). Idempotent: upserts by office code and user email.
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

// FR-002 categories with handling types and the per-category description prompt (IA §4.2).
const CATEGORIES: {
  name: string;
  handlingType: HandlingType;
  description: string;
  prompt: string;
  isComplaint?: boolean;
}[] = [
  {
    name: 'System Bug / Error',
    handlingType: 'INCIDENT',
    description: 'Something shows an error or is wrong',
    prompt: 'What were you doing? What happened? What did you expect? When did it start?',
  },
  {
    name: 'Technical Issue',
    handlingType: 'INCIDENT',
    description: "Can't access, slow, not loading",
    prompt: 'Which page or feature? Since when? Does it happen to others in your office?',
  },
  {
    name: 'Feature Request',
    handlingType: 'REQUEST',
    description: 'A new capability you need',
    prompt: 'What do you need to do, and why? How do you do it today?',
  },
  {
    name: 'System Enhancement Recommendation',
    handlingType: 'REQUEST',
    description: 'Improve what exists',
    prompt: 'What should change, and how would it help your work?',
  },
  {
    name: 'Complaint',
    handlingType: 'INCIDENT',
    description: 'About an ICT system or ICT support service',
    prompt: 'What happened, when, and which system or service was involved?',
    isComplaint: true,
  },
  {
    name: 'Suggestion',
    handlingType: 'REQUEST',
    description: 'An idea to make things better',
    prompt: 'What is your idea and what problem does it solve?',
  },
  {
    name: 'General Inquiry',
    handlingType: 'INQUIRY',
    description: 'A question about a system',
    prompt: 'What would you like to know?',
  },
  {
    name: 'Other Concern',
    handlingType: 'INQUIRY',
    description: 'Anything else',
    prompt: 'Tell us what you need.',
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
    // `--e2e`: the browser suite files tickets on every run as the same seeded people, so lift the
    // FR-010 hourly limit in this dev database (the limit has its own API test).
    if (process.argv.includes('--e2e')) {
      await prisma.setting.upsert({
        where: { key: 'ticket.submissionRateLimitPerHour' },
        create: { key: 'ticket.submissionRateLimitPerHour', value: 1000 },
        update: { value: 1000 },
      });
    }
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
          // Re-seeding restores the known sign-in state, so E2E runs repeat (MFA off, unlocked, active).
          update: {
            status: 'ACTIVE',
            deactivatedAt: null,
            recoveryCodes: { deleteMany: {} },
            credential: {
              update: {
                passwordHash,
                mustChangePassword: false,
                failedAttempts: 0,
                lockedUntil: null,
                mfaSecretEnc: null,
                mfaEnabledAt: null,
              },
            },
          },
        });
      }
    }
    for (const [i, c] of CATEGORIES.entries()) {
      await prisma.category.upsert({
        where: { name: c.name },
        create: {
          name: c.name,
          handlingType: c.handlingType,
          description: c.description,
          descriptionPrompt: c.prompt,
          isComplaint: !!c.isComplaint,
          sortOrder: i,
        },
        update: {},
      });
    }

    // Two teams at NHQ: tier 1 helpdesk and tier 2 systems team, with the NHQ agent and lead as members.
    const nhqId = paths.get('NHQ')!.id;
    const byEmail = async (local: string) =>
      (await prisma.user.findUniqueOrThrow({ where: { email: `${local}.test@isupport.local` } }))
        .id;
    const agentId = await byEmail('agent');
    const leadId = await byEmail('lead');
    const teams = [];
    for (const t of [
      { name: 'ICT Helpdesk', tier: 1 },
      { name: 'ICT Systems Team', tier: 2 },
    ]) {
      const team = await prisma.supportTeam.upsert({
        where: { name: t.name },
        create: { name: t.name, tier: t.tier, officeId: nhqId },
        update: {},
      });
      await prisma.teamMember.createMany({
        data: [agentId, leadId].map((userId) => ({ teamId: team.id, userId })),
        skipDuplicates: true,
      });
      await prisma.supportTeam.update({ where: { id: team.id }, data: { leadUserId: leadId } });
      teams.push(team);
    }

    // Four systems; e-Leave has no default team, so its tickets go to Triage (FR-023).
    const systems = [
      {
        name: 'FIIS',
        description: 'Fire Investigation and Suppression System',
        defaultTeamId: teams[1]!.id,
      },
      {
        name: 'Running Card System',
        description: 'Running cards and response records',
        defaultTeamId: teams[1]!.id,
      },
      {
        name: 'BFP Website',
        description: 'Public website and content',
        defaultTeamId: teams[0]!.id,
      },
      { name: 'e-Leave', description: 'Leave applications', defaultTeamId: null },
    ];
    for (const sys of systems) {
      await prisma.informationSystem.upsert({
        where: { name: sys.name },
        create: { ...sys, ownerOfficeId: nhqId },
        update: {},
      });
    }

    process.stdout.write(
      `Seeded ${OFFICES.length} offices, users, ${CATEGORIES.length} categories, 2 teams and 4 systems. Dev password: "${DEV_PASSWORD}"\n`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
