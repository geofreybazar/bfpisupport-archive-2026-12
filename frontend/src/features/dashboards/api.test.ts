import { formatMinutes, listLink } from './api';

describe('dashboard links (W17–W18)', () => {
  it('sends each preset to its list page with the same filters', () => {
    expect(listLink({ preset: 'queue_me', status: 'IN_PROGRESS' })).toBe(
      '/queue?view=queue_me&status=IN_PROGRESS',
    );
    expect(listLink({ preset: 'queue_team', priority: 'CRITICAL,HIGH' })).toBe(
      '/queue?view=queue_team&priority=CRITICAL%2CHIGH',
    );
    expect(listLink({ preset: 'triage', sort: 'submittedAt' })).toBe('/triage?sort=submittedAt');
    expect(listLink({ from: '2026-12-03', to: '2026-12-03' })).toBe(
      '/tickets?from=2026-12-03&to=2026-12-03',
    );
    expect(listLink({ preset: 'triage' })).toBe('/triage');
  });

  it('sends requester figures to My tickets', () => {
    expect(listLink({ status: 'RESOLVED' }, true)).toBe('/my-tickets?status=RESOLVED');
  });

  it('formats durations', () => {
    expect(formatMinutes(null)).toBe('—');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(125)).toBe('2h 05m');
    expect(formatMinutes(28 * 60)).toBe('1d 4h');
  });
});
