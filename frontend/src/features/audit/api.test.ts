import { diffRows, manilaDate, rangeProblem } from './api';

describe('audit helpers (W16)', () => {
  it('validates the range like the server', () => {
    expect(rangeProblem('2026-11-03', '2026-12-03')).toEqual({});
    expect(rangeProblem('', '2026-12-03')).toEqual({ from: 'Choose a start date.' });
    expect(rangeProblem('2026-12-03', '2026-12-01').to).toMatch(/on or after/);
    expect(rangeProblem('2025-01-01', '2026-12-03').to).toBe('Choose a range of up to 366 days.');
  });

  it('dates in Manila, not UTC', () => {
    // 3 Dec 2026, 17:00 UTC is already 4 Dec in Manila.
    expect(manilaDate(0, Date.parse('2026-12-03T17:00:00Z'))).toBe('2026-12-04');
  });

  it('lists every field from before and after, marking changes', () => {
    expect(diffRows({ value: 7, name: 'A' }, { value: 10, name: 'A', isActive: false })).toEqual([
      { field: 'value', before: '7', after: '10', changed: true },
      { field: 'name', before: 'A', after: 'A', changed: false },
      { field: 'isActive', before: '—', after: 'false', changed: true },
    ]);
  });
});
