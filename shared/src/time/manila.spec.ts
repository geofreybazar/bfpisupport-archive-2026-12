import { describe, expect, it } from 'vitest';
import { addDays, formatManila, manilaYear } from './manila.js';

describe('manilaYear', () => {
  it('rolls over at Manila midnight, not UTC midnight', () => {
    // 2026-12-31 16:00 UTC is 2027-01-01 00:00 in Manila.
    expect(manilaYear(new Date('2026-12-31T15:59:59Z'))).toBe(2026);
    expect(manilaYear(new Date('2026-12-31T16:00:00Z'))).toBe(2027);
  });
});

describe('formatManila', () => {
  it('shows Manila local time', () => {
    expect(formatManila(new Date('2026-06-01T00:30:00Z'))).toContain('8:30');
  });
});

describe('addDays', () => {
  it('adds exact 24-hour periods', () => {
    expect(addDays(new Date('2026-03-01T10:00:00Z'), 7).toISOString()).toBe(
      '2026-03-08T10:00:00.000Z',
    );
  });
});
