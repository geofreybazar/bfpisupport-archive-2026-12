import { describe, expect, it } from 'vitest';
import { parseNow } from './job-runner.js';

describe('parseNow', () => {
  const base = new Date('2026-12-01T00:00:00Z');

  it('moves time by days, hours or minutes', () => {
    expect(parseNow('+8d', base).toISOString()).toBe('2026-12-09T00:00:00.000Z');
    expect(parseNow('-2h', base).toISOString()).toBe('2026-11-30T22:00:00.000Z');
    expect(parseNow('+30m', base).toISOString()).toBe('2026-12-01T00:30:00.000Z');
  });

  it('accepts an ISO date and defaults to now', () => {
    expect(parseNow('2027-01-01T00:00:00Z', base).getUTCFullYear()).toBe(2027);
    expect(parseNow(undefined, base)).toBe(base);
  });

  it('rejects nonsense', () => {
    expect(() => parseNow('tomorrow', base)).toThrow(/Invalid/);
  });
});
