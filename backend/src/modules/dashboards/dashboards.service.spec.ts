import { describe, expect, it } from 'vitest';
import { median, periodDates, weeks } from './dashboards.service.js';

describe('periodDates (Manila calendar)', () => {
  it('covers this month, last month across a year end, the quarter and the year', () => {
    expect(periodDates('this_month', '2026-02-10')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(periodDates('last_month', '2026-01-05')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
    expect(periodDates('this_quarter', '2026-12-03')).toEqual({
      from: '2026-10-01',
      to: '2026-12-31',
    });
    expect(periodDates('this_year', '2026-12-03')).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    });
  });
});

describe('weeks', () => {
  it('splits a period into Monday–Sunday weeks clipped to its ends', () => {
    // 2026-12-01 is a Tuesday.
    expect(weeks('2026-12-01', '2026-12-15')).toEqual([
      { from: '2026-12-01', to: '2026-12-06' },
      { from: '2026-12-07', to: '2026-12-13' },
      { from: '2026-12-14', to: '2026-12-15' },
    ]);
    expect(weeks('2026-12-06', '2026-12-06')).toEqual([{ from: '2026-12-06', to: '2026-12-06' }]);
  });
});

describe('median', () => {
  it('handles empty, odd and even inputs', () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 10])).toBe(3);
  });
});
