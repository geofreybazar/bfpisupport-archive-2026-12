import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { ROLE_PERMISSIONS, ROLES, type Role } from '@isupport/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collectRouteAuth, type RouteAuth } from '../../../src/common/security/route-auth-check.js';
import { IMPORT_COLUMNS } from '../../../src/modules/organization/users/import/user-import.service.js';
import {
  Client,
  createCatalog,
  createOffice,
  createTeam,
  createUser,
  PNG,
  signInAs,
  startHarness,
  type Harness,
} from '../support/harness.js';

// T140 (constitution §V, SC-006): every registered route has allowed, denied and out-of-scope cases.
// Denied is generated here for every route from its declaration. Allowed and out-of-scope are tagged
// on the test that covers them, in the form `// @route <METHOD> <path> allowed scope`, with the path
// as `routes` below prints it (no /api/v1 prefix, `:param` placeholders). Out-of-scope cases for
// routes that act on one office, user, team, system or ticket are also generated (`SCOPED` below).

/** Routes with nothing to be out of scope of: no per-office, per-team or per-user resource. */
const SCOPE_EXEMPT: Record<string, string> = {
  'GET health': 'public liveness probe',
  'GET auth/csrf': 'public; issues a token to anyone',
  'POST auth/sign-in': 'public; acts on the credentials sent',
  'POST auth/refresh': 'public; acts on the caller’s own refresh cookie',
  'POST auth/sign-out': 'public; acts on the caller’s own session',
  'POST auth/forgot-password': 'public; same answer for any email',
  'POST auth/reset-password': 'public; acts on the token sent',
  'POST auth/mfa/verify': 'public; acts on the caller’s own challenge',
  'GET auth/me': 'the caller’s own account',
  'POST auth/change-password': 'the caller’s own account',
  'POST auth/mfa/enroll': 'the caller’s own account',
  'POST auth/mfa/activate': 'the caller’s own account',
  'GET notifications/unread-count': 'the caller’s own notifications',
  'POST notifications/read-all': 'the caller’s own notifications',
  'GET catalog/categories': 'the catalog is shared by every office',
  'GET catalog/systems': 'the catalog is shared by every office',
  'GET catalog/attachment-limits': 'system-wide settings',
  'GET catalog/priorities': 'system-wide settings',
  'GET admin/settings': 'system-wide settings',
  'PATCH admin/settings/:key': 'system-wide settings',
  'POST attachments': 'stages a file for the caller only',
  'POST tickets': 'creates a ticket for the caller only',
  'GET admin/users/import/template': 'a static CSV template',
  'GET dashboards/requester': 'the caller’s own tickets',
  // Bureau-wide reference data (catalog service): any admin reads them; categories have no office.
  'GET admin/teams': 'Bureau-wide reference data',
  'GET admin/systems': 'Bureau-wide reference data',
  'GET admin/categories': 'Bureau-wide reference data with no office',
  'POST admin/categories': 'Bureau-wide reference data with no office',
  'PATCH admin/categories/:id': 'Bureau-wide reference data with no office',
  'POST admin/categories/:id/deactivate': 'Bureau-wide reference data with no office',
};

const route = (r: RouteAuth) => r.route.replace(/\/+/g, '/').replace(' /', ' ').replace(/\/$/, '');

/** `// @route METHOD path allowed scope` tags in every API spec file. */
function tags(): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? walk(join(dir, e.name))
        : e.name.endsWith('.api.spec.ts')
          ? [join(dir, e.name)]
          : [],
    );
  for (const file of walk(join(import.meta.dirname, '..'))) {
    for (const m of readFileSync(file, 'utf8').matchAll(
      /@route (GET|POST|PUT|PATCH|DELETE) (\S+)((?: (?:allowed|scope))+)/g,
    )) {
      const key = `${m[1]} ${m[2]}`;
      const set = found.get(key) ?? new Set();
      for (const kind of m[3]!.trim().split(' ')) set.add(kind);
      found.set(key, set);
    }
  }
  return found;
}

let h: Harness;
let routes: RouteAuth[];
/** Routes whose out-of-scope case the sweep below generated. */
const generated = new Set<string>();
afterAll(() => h.app.close());

beforeAll(async () => {
  h = await startHarness();
  routes = collectRouteAuth(h.app.get(DiscoveryService), h.app.get(Reflector));
});

/** Sends `method path` with placeholder ids and an empty body; guards answer before validation. */
function call(client: Client, r: RouteAuth) {
  const [method, path] = route(r).split(' ') as [string, string];
  const url = `/${path.replace(/:ref/g, 'ISP-2026-000001').replace(/:\w+/g, '1')}`;
  return method === 'GET'
    ? client.get(url)
    : client.send(method.toLowerCase() as 'post' | 'put' | 'patch' | 'delete', url);
}

describe('route authorization coverage (T140, SC-006)', () => {
  it('finds every route and each declares its access', () => {
    expect(routes.length).toBeGreaterThan(90);
    expect(routes.filter((r) => r.access === 'none').map(route)).toEqual([]);
  });

  it('denies every non-public route to an anonymous caller with 401', async () => {
    const anon = await new Client(h).init();
    const wrong: string[] = [];
    for (const r of routes.filter((x) => x.access !== 'public')) {
      const res = await call(anon, r);
      if (res.status !== 401) wrong.push(`${route(r)} → ${res.status}`);
    }
    expect(wrong).toEqual([]);
  });

  it('denies every permission route with 403 to each role that lacks the permission', async () => {
    const office = await createOffice(h.prisma);
    const wrong: string[] = [];
    let denials = 0;
    for (const role of ROLES as readonly Role[]) {
      // Every user is also a requester (roles are additive), as createUser makes them.
      const held = new Set([...ROLE_PERMISSIONS.REQUESTER, ...ROLE_PERMISSIONS[role]]);
      const user = await createUser(h.prisma, office.id, [role]);
      const client = await signInAs(h, user.email);
      for (const r of routes.filter((x) => x.access === 'permission')) {
        if (r.permissions.some((p) => held.has(p))) continue;
        denials += 1;
        const res = await call(client, r);
        if (res.status !== 403) wrong.push(`${role} ${route(r)} → ${res.status}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(denials).toBeGreaterThan(100);
  });

  it('keeps every Region 1 record from a Region 2 user who holds every role', async () => {
    const nhq = await createOffice(h.prisma, undefined, 'NHQ');
    const r1 = await createOffice(h.prisma, nhq, 'Region 1');
    const r2 = await createOffice(h.prisma, nhq, 'Region 2');
    const unit = await h.prisma.unit.create({ data: { officeId: r1.id, name: 'R1 Unit' } });
    const r1Agent = await createUser(h.prisma, r1.id, ['SUPPORT_AGENT']);
    const team = await createTeam(h.prisma, r1.id, [r1Agent.id]);
    const { category, system } = await createCatalog(h.prisma, r1.id, team.id);
    const r1Requester = await createUser(h.prisma, r1.id);
    const requester = await signInAs(h, r1Requester.email);
    const file = (await requester.upload(PNG, 'shot.png')).body.id as string;
    const ref = (
      await requester.post('/tickets', {
        categoryId: category.id,
        systemId: system.id,
        subject: 'Region 1 printer',
        description: 'The region 1 printer is down again.',
        attachmentIds: [],
      })
    ).body.referenceNumber as string;
    const notification = await h.prisma.notification.findFirstOrThrow({
      where: { userId: r1Requester.id },
    });
    const r1Admin = await signInAs(h, (await createUser(h.prisma, r1.id, ['ADMINISTRATOR'])).email);
    const csv = `${IMPORT_COLUMNS.join(',')}\r\nCruz,Ana,,FO1,${r1.code},ana.cruz.test@isupport.local,,`;
    const batch = (
      await r1Admin.agent
        .post('/api/v1/admin/users/import/preview')
        .set('Origin', h.origin)
        .set('X-CSRF-Token', r1Admin.csrf)
        .attach('file', Buffer.from(csv, 'utf8'), 'people.csv')
    ).body.previewId as string;
    expect([file, ref, batch].every(Boolean), 'fixtures').toBe(true);

    const v = { expectedVersion: 1 };
    const reason = 'Out-of-scope check.';
    // An office the outsider may use, so only the user is out of scope.
    const person = { firstName: 'Ana', lastName: 'Cruz', rankOrPosition: 'FO1', officeId: r2.id };
    // Route → [concrete path, body, expected status]. Catalog records are Bureau-wide reference
    // data, so their scope is the office they point at: a 400 naming the field, not a 404.
    const SCOPED: Record<string, [string, object | undefined, number]> = {
      'GET tickets/:ref': [`tickets/${ref}`, undefined, 404],
      'GET tickets/:ref/timeline': [`tickets/${ref}/timeline`, undefined, 404],
      'GET tickets/:ref/assignable': [`tickets/${ref}/assignable`, undefined, 404],
      'POST tickets/:ref/messages': [
        `tickets/${ref}/messages`,
        { kind: 'PUBLIC_REPLY', body: 'Hi', attachmentIds: [] },
        404,
      ],
      'POST tickets/:ref/redactions': [
        `tickets/${ref}/redactions`,
        { target: 'description', reason },
        404,
      ],
      'POST tickets/:ref/actions/assign': [
        `tickets/${ref}/actions/assign`,
        { ...v, teamId: team.id, priority: 'MEDIUM' },
        404,
      ],
      'POST tickets/:ref/actions/start': [`tickets/${ref}/actions/start`, v, 404],
      'POST tickets/:ref/actions/await-requester': [
        `tickets/${ref}/actions/await-requester`,
        { ...v, message: 'Which one?' },
        404,
      ],
      'POST tickets/:ref/actions/resume': [`tickets/${ref}/actions/resume`, v, 404],
      'POST tickets/:ref/actions/resolve': [
        `tickets/${ref}/actions/resolve`,
        { ...v, resolutionSummary: 'Replaced the toner.' },
        404,
      ],
      'POST tickets/:ref/actions/reassign': [
        `tickets/${ref}/actions/reassign`,
        { ...v, teamId: team.id, reason },
        404,
      ],
      'POST tickets/:ref/actions/escalate': [
        `tickets/${ref}/actions/escalate`,
        { ...v, reason, toLead: true },
        404,
      ],
      'POST tickets/:ref/actions/confirm': [`tickets/${ref}/actions/confirm`, v, 404],
      'POST tickets/:ref/actions/reopen': [`tickets/${ref}/actions/reopen`, { ...v, reason }, 404],
      'POST tickets/:ref/actions/set-priority': [
        `tickets/${ref}/actions/set-priority`,
        { ...v, priority: 'HIGH' },
        404,
      ],
      'POST tickets/:ref/actions/reclassify': [
        `tickets/${ref}/actions/reclassify`,
        { ...v, categoryId: category.id },
        404,
      ],
      'POST tickets/:ref/actions/reject': [
        `tickets/${ref}/actions/reject`,
        { ...v, reason: 'OTHER', note: reason },
        404,
      ],
      'POST tickets/:ref/links': [
        `tickets/${ref}/links`,
        { type: 'RELATED_TO', targetReference: ref },
        404,
      ],
      'GET attachments/:id/download': [`attachments/${file}/download`, undefined, 404],
      'DELETE attachments/:id': [`attachments/${file}`, undefined, 404],
      'POST notifications/:id/read': [`notifications/${notification.id}/read`, undefined, 404],
      'GET admin/users/:id': [`admin/users/${r1Agent.id}`, undefined, 404],
      'PATCH admin/users/:id': [`admin/users/${r1Agent.id}`, person, 404],
      'PUT admin/users/:id/roles': [`admin/users/${r1Agent.id}/roles`, { roles: [] }, 404],
      'POST admin/users/:id/deactivate': [`admin/users/${r1Agent.id}/deactivate`, undefined, 404],
      'POST admin/users/:id/reactivate': [`admin/users/${r1Agent.id}/reactivate`, undefined, 404],
      'POST admin/users/:id/reset-password': [
        `admin/users/${r1Agent.id}/reset-password`,
        undefined,
        404,
      ],
      'POST admin/users/:id/unlock': [`admin/users/${r1Agent.id}/unlock`, undefined, 404],
      'POST admin/users/:id/reset-mfa': [`admin/users/${r1Agent.id}/reset-mfa`, undefined, 404],
      'GET admin/users/import/:id/result.csv': [
        `admin/users/import/${batch}/result.csv`,
        undefined,
        404,
      ],
      'POST admin/users/import/commit': ['admin/users/import/commit', { previewId: batch }, 404],
      'GET admin/offices/:id': [`admin/offices/${r1.id}`, undefined, 404],
      'PATCH admin/offices/:id': [`admin/offices/${r1.id}`, { name: 'Renamed' }, 404],
      'POST admin/offices/:id/move': [`admin/offices/${r1.id}/move`, { parentId: r2.id }, 404],
      'POST admin/offices/:id/deactivate': [`admin/offices/${r1.id}/deactivate`, undefined, 404],
      'GET admin/offices/:id/units': [`admin/offices/${r1.id}/units`, undefined, 404],
      'POST admin/offices/:id/units': [`admin/offices/${r1.id}/units`, { name: 'New unit' }, 404],
      'PATCH admin/units/:id': [`admin/units/${unit.id}`, { name: 'Renamed' }, 404],
      'GET admin/:resource/:id/audit': [`admin/offices/${r1.id}/audit`, undefined, 404],
      'PATCH admin/teams/:id': [
        `admin/teams/${team.id}`,
        { name: 'T', officeId: r1.id, tier: 1, leadUserId: null },
        400,
      ],
      'PUT admin/teams/:id/members': [`admin/teams/${team.id}/members`, { userIds: [] }, 400],
      'POST admin/teams/:id/deactivate': [`admin/teams/${team.id}/deactivate`, undefined, 400],
      'PATCH admin/systems/:id': [
        `admin/systems/${system.id}`,
        { name: 'S', ownerOfficeId: r1.id, defaultTeamId: null },
        400,
      ],
      'POST admin/systems/:id/deactivate': [
        `admin/systems/${system.id}/deactivate`,
        undefined,
        400,
      ],
    };
    const outsider = await signInAs(h, (await createUser(h.prisma, r2.id, [...ROLES])).email);
    const got: Record<string, number> = {};
    const want: Record<string, number> = {};
    for (const [r, [path, body, status]] of Object.entries(SCOPED)) {
      const method = r.split(' ')[0]!.toLowerCase();
      const res =
        method === 'get'
          ? await outsider.get(`/${path}`)
          : await outsider.send(method as 'post' | 'put' | 'patch' | 'delete', `/${path}`, body);
      got[r] = res.status;
      want[r] = status;
    }
    expect(got).toEqual(want);
    for (const r of Object.keys(SCOPED)) generated.add(r);

    // Bulk actions answer per item: the Region 1 ticket is reported as not found.
    const bulk = await outsider.post('/tickets/bulk/reject', {
      items: [{ reference: ref, expectedVersion: 1 }],
      reason: 'OTHER',
      note: reason,
    });
    expect(bulk.body.results).toEqual([
      { reference: ref, ok: false, code: 'NOT_FOUND', message: expect.any(String) },
    ]);
    generated.add('POST tickets/bulk/reject');
  });

  it('has an allowed case tagged for every route', () => {
    const t = tags();
    expect(routes.map(route).filter((r) => !t.get(r)?.has('allowed'))).toEqual([]);
  });

  it('has an out-of-scope case tagged for every route that acts on scoped data', () => {
    const t = tags();
    expect(
      routes
        .map(route)
        .filter((r) => !(r in SCOPE_EXEMPT) && !generated.has(r) && !t.get(r)?.has('scope')),
    ).toEqual([]);
  });

  it('tags and exempts only routes that exist', () => {
    const all = new Set(routes.map(route));
    expect([...tags().keys(), ...Object.keys(SCOPE_EXEMPT)].filter((r) => !all.has(r))).toEqual([]);
  });
});
