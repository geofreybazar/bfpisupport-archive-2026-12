import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createOffice,
  createUser,
  signInAs,
  startHarness,
  type Client,
  type Harness,
} from '../support/harness.js';

let h: Harness;
let nhq: Awaited<ReturnType<typeof createOffice>>;
let r1: typeof nhq;
let r2: typeof nhq;
let r2district: typeof nhq;
let regionalAdmin: Client;
let agent: Client;

beforeAll(async () => {
  h = await startHarness();
  nhq = await createOffice(h.prisma, undefined, 'NHQ');
  r1 = await createOffice(h.prisma, nhq, 'Region 1');
  r2 = await createOffice(h.prisma, nhq, 'Region 2');
  r2district = await createOffice(h.prisma, r2, 'District 2-A');
  regionalAdmin = await signInAs(h, (await createUser(h.prisma, r1.id, ['ADMINISTRATOR'])).email);
  agent = await signInAs(h, (await createUser(h.prisma, r1.id, ['SUPPORT_AGENT'])).email);
});
afterAll(() => h.app.close());

const audits = (action: string) =>
  h.prisma.auditEntry.count({ where: { action: action as never } });

describe('/admin/offices (FR-062, FR-063, US6 scenario 3)', () => {
  // @route GET admin/offices/tree allowed scope
  it('lists only the admin’s subtree', async () => {
    const res = await regionalAdmin.get('/admin/offices/tree');
    expect(res.status).toBe(200);
    expect(res.body.map((o: { name: string }) => o.name)).toEqual(['Region 1']);
  });

  // @route GET admin/offices allowed scope
  // @route GET admin/offices/:id allowed
  // @route GET admin/offices/:id/units allowed
  it('lists, reads and lists units of an office in scope', async () => {
    const list = await regionalAdmin.get('/admin/offices');
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).toContain('Region 1');
    expect(JSON.stringify(list.body)).not.toContain('Region 2');
    const one = await regionalAdmin.get(`/admin/offices/${r1.id}`);
    expect(one.status).toBe(200);
    expect(one.body).toMatchObject({ id: r1.id, name: 'Region 1' });
    expect((await regionalAdmin.get(`/admin/offices/${r1.id}/units`)).status).toBe(200);
  });

  it('denies a role without admin.offices (403) and hides out-of-scope offices (404)', async () => {
    expect((await agent.get('/admin/offices/tree')).status).toBe(403);
    expect((await regionalAdmin.get(`/admin/offices/${r2.id}`)).status).toBe(404);
    expect(
      (await regionalAdmin.send('patch', `/admin/offices/${r2.id}`, { name: 'Hijacked' })).status,
    ).toBe(404);
  });

  it('creates a district under the region with a correct path and an audit row', async () => {
    const res = await regionalAdmin.post('/admin/offices', {
      code: 'r1-d9',
      name: 'District 1-Z',
      level: 'DISTRICT_PROVINCIAL',
      parentId: r1.id,
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ code: 'R1-D9', path: `${r1.path}${res.body.id}/` });
    expect(await audits('OFFICE_CREATED')).toBe(1);
  });

  it('enforces the level rule', async () => {
    const res = await regionalAdmin.post('/admin/offices', {
      code: 'BAD1',
      name: 'Station under region',
      level: 'CITY_MUNICIPAL_STATION',
      parentId: r1.id,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.fields[0].path).toBe('level');
  });

  // @route POST admin/offices scope
  it('refuses to create under an out-of-scope parent (404)', async () => {
    const res = await regionalAdmin.post('/admin/offices', {
      code: 'R2-X',
      name: 'Sneaky',
      level: 'DISTRICT_PROVINCIAL',
      parentId: r2.id,
    });
    expect(res.status).toBe(404);
  });

  it('moves a subtree and rewrites every descendant path (NHQ admin)', async () => {
    const nhqAdmin = await signInAs(
      h,
      (await createUser(h.prisma, nhq.id, ['ADMINISTRATOR'])).email,
    );
    const station = await createOffice(h.prisma, r2district, 'Station 2-A-1');
    const res = await nhqAdmin.post(`/admin/offices/${r2district.id}/move`, { parentId: r1.id });
    expect(res.status).toBe(201);
    expect(res.body.path).toBe(`${r1.path}${r2district.id}/`);
    const moved = await h.prisma.office.findUniqueOrThrow({ where: { id: station.id } });
    expect(moved.path).toBe(`${r1.path}${r2district.id}/${station.id}/`);
    expect(await audits('OFFICE_MOVED')).toBe(1);
  });

  it('blocks deactivation while active users remain, then deactivates and audits', async () => {
    const district = await createOffice(h.prisma, r1, 'District 1-Y');
    const user = await createUser(h.prisma, district.id);
    const blocked = await regionalAdmin.post(`/admin/offices/${district.id}/deactivate`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toMatch(/1 active users/);

    await h.prisma.user.update({ where: { id: user.id }, data: { status: 'DEACTIVATED' } });
    const ok = await regionalAdmin.post(`/admin/offices/${district.id}/deactivate`);
    expect(ok.status).toBe(201);
    expect(ok.body.isActive).toBe(false);
    expect(await audits('OFFICE_DEACTIVATED')).toBe(1);
  });
});

describe('/admin/offices/:id/units and /admin/units/:id', () => {
  it('creates and renames units in scope, audits both, and 404s out of scope', async () => {
    const created = await regionalAdmin.post(`/admin/offices/${r1.id}/units`, {
      name: 'ICT Section',
    });
    expect(created.status).toBe(201);
    const renamed = await regionalAdmin.send('patch', `/admin/units/${created.body.id}`, {
      name: 'ICT Unit',
    });
    expect(renamed.body.name).toBe('ICT Unit');
    expect(await audits('UNIT_CREATED')).toBe(1);
    expect(await audits('UNIT_UPDATED')).toBe(1);

    const other = await h.prisma.unit.create({ data: { officeId: nhq.id, name: 'NHQ Unit' } });
    expect(
      (await regionalAdmin.send('patch', `/admin/units/${other.id}`, { name: 'Renamed' })).status,
    ).toBe(404);
    expect((await agent.post(`/admin/offices/${r1.id}/units`, { name: 'Nope' })).status).toBe(403);
  });
});
