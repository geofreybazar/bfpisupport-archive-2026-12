import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Client,
  createCatalog,
  createOffice,
  createUser,
  signInAs,
  startHarness,
  type Harness,
} from '../support/harness.js';

// T141 (NFR-002): security headers, CSRF origin checks, and stored script returned as data only.
let h: Harness;
let requester: Client;
let catalog: Awaited<ReturnType<typeof createCatalog>>;
afterAll(() => h.app.close());

beforeAll(async () => {
  h = await startHarness();
  const nhq = await createOffice(h.prisma, undefined, 'NHQ');
  catalog = await createCatalog(h.prisma, nhq.id);
  requester = await signInAs(h, (await createUser(h.prisma, nhq.id)).email);
});

describe('security headers (NFR-002)', () => {
  it('sends CSP, HSTS, nosniff and no framing on API responses', async () => {
    for (const res of [await requester.get('/auth/me'), await requester.get('/nope')]) {
      const csp = res.headers['content-security-policy'] as string;
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("script-src 'self'");
      expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("object-src 'none'");
      expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(res.headers['x-powered-by']).toBeUndefined();
    }
  });
});

describe('CSRF (NFR-002, R-07)', () => {
  const body = () => ({
    categoryId: catalog.category.id,
    systemId: catalog.system.id,
    subject: 'Cross-site attempt',
    description: 'This should never be created.',
    attachmentIds: [],
  });

  it('refuses a signed-in POST from another origin, even with the token', async () => {
    const res = await requester.agent
      .post('/api/v1/tickets')
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', requester.csrf)
      .send(body());
    expect(res.status).toBe(403);
    expect(await h.prisma.ticket.count()).toBe(0);
  });

  it('refuses a signed-in POST without the token', async () => {
    const res = await requester.agent.post('/api/v1/tickets').set('Origin', h.origin).send(body());
    expect(res.status).toBe(403);
    expect(await h.prisma.ticket.count()).toBe(0);
  });
});

describe('stored script (NFR-002)', () => {
  it('stores and returns markup verbatim as JSON, never as HTML', async () => {
    const script = '<script>window.__xss = 1</script><img src=x onerror="window.__xss = 1">';
    const created = await requester.post('/tickets', {
      categoryId: catalog.category.id,
      systemId: catalog.system.id,
      subject: `Probe ${script}`.slice(0, 120),
      description: `Description ${script}`,
      attachmentIds: [],
    });
    expect(created.status).toBe(201);
    const ref = created.body.referenceNumber as string;
    const reply = await requester.post(`/tickets/${ref}/messages`, {
      kind: 'PUBLIC_REPLY',
      body: script,
      attachmentIds: [],
    });
    expect(reply.status).toBe(201);

    const detail = await requester.get(`/tickets/${ref}`);
    expect(detail.headers['content-type']).toMatch(/^application\/json/);
    expect(detail.body.subject).toBe(`Probe ${script}`.slice(0, 120));
    expect(detail.body.description).toBe(`Description ${script}`);
    const timeline = await requester.get(`/tickets/${ref}/timeline`);
    expect(timeline.headers['content-type']).toMatch(/^application\/json/);
    expect(JSON.stringify(timeline.body)).toContain(JSON.stringify(script).slice(1, -1));
  });
});
