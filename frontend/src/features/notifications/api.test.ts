import { badgeText, dayLabel } from './api';

describe('notification helpers (W15)', () => {
  const now = new Date('2026-12-03T02:00:00Z'); // 10:00 AM in Manila, 3 Dec

  it('groups by Manila day, not UTC', () => {
    expect(dayLabel('2026-12-02T16:30:00Z', now)).toBe('Today'); // 00:30, 3 Dec in Manila
    expect(dayLabel('2026-12-02T15:30:00Z', now)).toBe('Yesterday'); // 23:30, 2 Dec in Manila
    expect(dayLabel('2026-11-30T03:00:00Z', now)).toBe('Nov 30, 2026');
  });

  it('caps the badge at 9+', () => {
    expect(badgeText(3)).toBe('3');
    expect(badgeText(12)).toBe('9+');
  });
});
