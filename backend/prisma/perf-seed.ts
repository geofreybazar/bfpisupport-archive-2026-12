// Performance seed (T142, NFR-003/NFR-004): 300k tickets and 3M events at production-like spread.
// Usage: DATABASE_URL=postgresql://…/isupport_perf?… npm run perf:seed -w backend
// Runs the migrations and the development seed (for the k6 sign-in accounts), then bulk SQL.
import { execFileSync } from 'node:child_process';
import pg from 'pg';

const TICKETS = 300_000;
const EVENTS_PER_TICKET = 10;
const REQUESTERS = 30_000;
const TEAMS = 40; // 10 agents each, one system each

const url = process.env['DATABASE_URL'] ?? '';
const dbName = url ? new URL(url).pathname.slice(1) : '';
if (!dbName.endsWith('_perf')) {
  console.error('Refusing to run: set DATABASE_URL to a database whose name ends in _perf.');
  process.exit(1);
}

const backend = new URL('..', import.meta.url).pathname;
execFileSync('npx', ['prisma', 'migrate', 'deploy'], { cwd: backend, stdio: 'inherit' });
execFileSync('node', ['dist/cli/seed.js'], { cwd: backend, stdio: 'inherit' });

const db = new pg.Client({ connectionString: url });
await db.connect();
const step = async (label: string, sql: string) => {
  const t = Date.now();
  const res = await db.query(sql);
  console.log(`${label}: ${res.rowCount ?? 0} rows, ${((Date.now() - t) / 1000).toFixed(1)} s`);
};

const { rows } = await db.query<{ n: number }>(
  `SELECT (SELECT count(*) FROM "Ticket") + (SELECT count(*) FROM "Office" WHERE code = 'P3') AS n`,
);
if (Number(rows[0]!.n) > 0) {
  console.error(`${dbName} already holds perf data: drop and recreate it to re-seed.`);
  process.exit(1);
}

// ── Organisation: 15 more regions × 5 districts × 10 stations (≈ the Bureau's spread) ──
await step(
  'regions',
  `INSERT INTO "Office" (code, name, level, "parentId", path, "updatedAt")
   SELECT 'P' || r, 'Perf Region ' || r, 'REGIONAL', nhq.id, '', now()
   FROM generate_series(3, 17) r, (SELECT id FROM "Office" WHERE code = 'NHQ') nhq`,
);
await step(
  'districts',
  `INSERT INTO "Office" (code, name, level, "parentId", path, "updatedAt")
   SELECT p.code || '-D' || d, 'Perf District ' || p.code || '-' || d, 'DISTRICT_PROVINCIAL', p.id, '', now()
   FROM "Office" p, generate_series(1, 5) d WHERE p.code ~ '^P[0-9]+$'`,
);
await step(
  'stations',
  `INSERT INTO "Office" (code, name, level, "parentId", path, "updatedAt")
   SELECT p.code || '-S' || s, 'Perf Station ' || p.code || '-' || s, 'CITY_MUNICIPAL_STATION', p.id, '', now()
   FROM "Office" p, generate_series(1, 10) s WHERE p.code ~ '^P[0-9]+-D[0-9]+$'`,
);
for (let level = 0; level < 3; level++)
  await step(
    'office paths',
    `UPDATE "Office" c SET path = p.path || c.id || '/'
     FROM "Office" p WHERE c."parentId" = p.id AND c.path = '' AND p.path <> ''`,
  );

// ── People, teams and systems ──
await step(
  'requesters',
  `WITH st AS (SELECT array_agg(id) a, count(*)::int n FROM "Office" WHERE level = 'CITY_MUNICIPAL_STATION')
   INSERT INTO "User" (id, email, "firstName", "lastName", "rankOrPosition", "officeId", "updatedAt")
   SELECT gen_random_uuid(), 'perf.user' || i || '@isupport.local', 'Perf', 'User ' || i, 'FO1',
          st.a[1 + floor(random() * st.n)::int], now()
   FROM generate_series(1, ${REQUESTERS}) i, st`,
);
await step(
  'agents',
  `INSERT INTO "User" (id, email, "firstName", "lastName", "rankOrPosition", "officeId", "updatedAt")
   SELECT gen_random_uuid(), 'perf.agent' || i || '@isupport.local', 'Perf', 'Agent ' || i, 'FO2',
          (SELECT id FROM "Office" WHERE code = 'P' || (3 + (i - 1) / 10 % 15)), now()
   FROM generate_series(1, ${TEAMS * 10}) i`,
);
await step(
  'roles',
  `INSERT INTO "UserRole" ("userId", role)
   SELECT id, 'REQUESTER'::"Role" FROM "User" WHERE email LIKE 'perf.%'
   UNION ALL SELECT id, 'SUPPORT_AGENT'::"Role" FROM "User" WHERE email LIKE 'perf.agent%'`,
);
await step(
  'teams',
  `INSERT INTO "SupportTeam" (name, "officeId", "updatedAt")
   SELECT 'Perf Team ' || i, (SELECT id FROM "Office" WHERE code = 'P' || (3 + (i - 1) % 15)), now()
   FROM generate_series(1, ${TEAMS}) i`,
);
await step(
  'members',
  `INSERT INTO "TeamMember" ("teamId", "userId")
   SELECT t.id, u.id FROM "User" u
   JOIN "SupportTeam" t ON t.name = 'Perf Team ' || (1 + (substring(u.email from 'perf\\.agent([0-9]+)@')::int - 1) / 10)
   WHERE u.email LIKE 'perf.agent%'`,
);
await step(
  'systems',
  `INSERT INTO "InformationSystem" (name, "ownerOfficeId", "defaultTeamId", "updatedAt")
   SELECT 'Perf System ' || t.id, t."officeId", t.id, now() FROM "SupportTeam" t WHERE t.name LIKE 'Perf Team %'`,
);

// ── Tickets: spread evenly over 5 years, 10% "not sure" (triage); a few for the k6 requester ──
await step(
  'ticket plan',
  `CREATE TEMP TABLE pt AS
   WITH req AS (SELECT array_agg(id) a, count(*)::int n FROM "User" WHERE email LIKE 'perf.user%'),
        me  AS (SELECT id FROM "User" WHERE email = 'requester.test@isupport.local'),
        sys AS (SELECT array_agg(id) a, count(*)::int n FROM "InformationSystem" WHERE "isActive"),
        cat AS (SELECT array_agg(id) a, count(*)::int n FROM "Category" WHERE "isActive")
   SELECT i,
          CASE WHEN i % 5000 = 0 THEN me.id ELSE req.a[1 + floor(random() * req.n)::int] END AS requester,
          CASE WHEN random() < 0.1 THEN NULL ELSE sys.a[1 + floor(random() * sys.n)::int] END AS system,
          cat.a[1 + floor(random() * cat.n)::int] AS category,
          now() - random() * interval '1826 days' AS sub, -- 5 years at ~5,000 a month (NFR-004)
          random() AS r1, random() AS r2
   FROM generate_series(1, ${TICKETS}) i, req, me, sys, cat`,
);
await step(
  'ticket states',
  `CREATE TEMP TABLE ps AS
   SELECT pt.*, u."officeId" AS office, c.name AS cat_name, s.name AS sys_name,
          extract(year FROM pt.sub AT TIME ZONE 'Asia/Manila')::int AS yr,
          CASE WHEN now() - pt.sub < interval '14 days'
               THEN (ARRAY['SUBMITTED','ASSIGNED','IN_PROGRESS','PENDING_USER_RESPONSE','RESOLVED'])[1 + floor(pt.r1 * 5)::int]
               WHEN pt.r1 < 0.06 THEN 'REJECTED' ELSE 'CLOSED' END AS status,
          COALESCE(s."defaultTeamId",
                   (SELECT id FROM "SupportTeam" WHERE name = 'Perf Team ' || (1 + pt.i % ${TEAMS}))) AS team
   FROM pt JOIN "User" u ON u.id = pt.requester JOIN "Category" c ON c.id = pt.category
   LEFT JOIN "InformationSystem" s ON s.id = pt.system`,
);
await step(
  'tickets',
  `WITH m AS (SELECT "teamId", array_agg("userId") a, count(*)::int n FROM "TeamMember" GROUP BY 1)
   INSERT INTO "Ticket" (id, "referenceNumber", "requesterId", "officeId", "categoryId", "categoryNameSnapshot",
     "systemId", "systemNameSnapshot", subject, description, priority, status, "teamId", "assigneeId",
     "needsTriage", "rejectionReason", "resolutionSummary", "submittedAt", "firstResponseAt", "resolvedAt",
     "closedAt", "pendingSince", "closedBy", version, "createdAt", "updatedAt")
   SELECT gen_random_uuid(),
          'ISP-' || ps.yr || '-' || lpad((row_number() OVER (PARTITION BY ps.yr ORDER BY ps.sub))::text, 6, '0'),
          ps.requester, ps.office, ps.category, ps.cat_name, ps.system, ps.sys_name,
          'Perf ticket ' || ps.i || ' ' || (ARRAY['printer offline','FIIS save freezes','email not syncing','map layer missing','password reset','report export fails'])[1 + ps.i % 6],
          'Generated for performance testing. Ticket ' || ps.i || ' describes a problem in enough words to be realistic.',
          CASE WHEN ps.status = 'SUBMITTED' THEN NULL
               ELSE (ARRAY['LOW','MEDIUM','HIGH','CRITICAL'])[1 + floor(ps.r2 * 4)::int]::"Priority" END,
          ps.status::"TicketStatus",
          CASE WHEN ps.status = 'SUBMITTED' AND ps.system IS NULL THEN NULL ELSE ps.team END,
          CASE WHEN ps.status IN ('SUBMITTED','ASSIGNED','REJECTED') AND ps.r2 < 0.5 THEN NULL
               WHEN ps.status IN ('SUBMITTED','REJECTED') THEN NULL
               ELSE m.a[1 + floor(random() * m.n)::int] END,
          ps.status = 'SUBMITTED' AND ps.system IS NULL,
          CASE WHEN ps.status = 'REJECTED' THEN 'OUT_OF_SCOPE'::"RejectionReason" END,
          CASE WHEN ps.status IN ('RESOLVED','CLOSED') THEN 'Fixed and confirmed with the requester.' END,
          ps.sub,
          CASE WHEN ps.status NOT IN ('SUBMITTED','ASSIGNED') THEN ps.sub + interval '2 hours' END,
          CASE WHEN ps.status IN ('RESOLVED','CLOSED') THEN ps.sub + interval '1 day' END,
          CASE WHEN ps.status IN ('CLOSED','REJECTED') THEN ps.sub + interval '4 days' END,
          CASE WHEN ps.status = 'PENDING_USER_RESPONSE' THEN ps.sub + interval '3 hours' END,
          CASE WHEN ps.status = 'CLOSED' THEN 'AUTO_RESOLVED'::"ClosedBy" END,
          5, ps.sub, LEAST(now(), ps.sub + interval '4 days')
   FROM ps LEFT JOIN m ON m."teamId" = ps.team`,
);
await step(
  'number counters',
  `INSERT INTO "TicketNumberCounter" (year, "lastValue")
   SELECT split_part("referenceNumber", '-', 2)::int, max(split_part("referenceNumber", '-', 3)::int)
   FROM "Ticket" GROUP BY 1
   ON CONFLICT (year) DO UPDATE SET "lastValue" = GREATEST("TicketNumberCounter"."lastValue", EXCLUDED."lastValue")`,
);
await step(
  'events',
  `INSERT INTO "TicketEvent" (id, "ticketId", "actorId", type, data, "visibleToRequester", "createdAt")
   SELECT gen_random_uuid(), t.id,
          CASE WHEN k = 1 THEN t."requesterId" ELSE t."assigneeId" END,
          (ARRAY['SUBMITTED','ROUTED','ASSIGNED','STATUS_CHANGED','MESSAGE_ADDED','PRIORITY_CHANGED',
                 'MESSAGE_ADDED','STATUS_CHANGED','ESCALATED','STATUS_CHANGED'])[k]::"TicketEventType",
          '{}', k NOT IN (6, 9), t."submittedAt" + k * interval '37 minutes'
   FROM "Ticket" t, generate_series(1, ${EVENTS_PER_TICKET}) k`,
);
await step(
  'messages',
  `INSERT INTO "Message" (id, "ticketId", "authorId", kind, body, "createdAt")
   SELECT gen_random_uuid(), t.id, COALESCE(CASE WHEN k = 2 THEN t."assigneeId" END, t."requesterId"),
          'PUBLIC_REPLY', 'Message ' || k || ' on this ticket, with a few words of detail.',
          t."submittedAt" + k * interval '1 hour'
   FROM "Ticket" t, generate_series(1, 2) k`,
);
await step('analyze', 'VACUUM ANALYZE');
await db.end();
