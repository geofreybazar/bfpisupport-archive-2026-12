import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, startHarness, type Harness } from '../support/harness.js';

let h: Harness;

beforeAll(async () => {
  process.env['THROTTLE_IN_TESTS'] = '1';
  h = await startHarness();
});
afterAll(async () => {
  delete process.env['THROTTLE_IN_TESTS'];
  await h.app.close();
});

describe('sign-in rate limit (FR-065b, R-06)', () => {
  it('returns 429 RATE_LIMITED with Retry-After after 10 attempts a minute from one IP', async () => {
    const client = await new Client(h).init();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const res = await client.post('/auth/sign-in', {
        email: `x${i}.test@isupport.local`,
        password: 'nope-nope-nope',
      });
      statuses.push(res.status);
      if (res.status === 429) {
        expect(res.body.error.code).toBe('RATE_LIMITED');
        expect(res.headers['retry-after']).toBeDefined();
      }
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
