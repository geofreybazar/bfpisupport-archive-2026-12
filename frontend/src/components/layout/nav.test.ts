import { permissionsFor } from '@isupport/shared';
import { isRequesterOnly, visibleNav } from './nav';

const labels = (roles: Parameters<typeof permissionsFor>[0]) =>
  visibleNav([...permissionsFor(roles)]).flatMap((g) => g.items.map((i) => i.label));

describe('navigation by role (IA §2.2)', () => {
  it('shows requesters only their own items', () => {
    expect(labels(['REQUESTER'])).toEqual(['Dashboard', 'My tickets', 'Help']);
    expect(isRequesterOnly([...permissionsFor(['REQUESTER'])])).toBe(true);
  });

  it('shows agents the work queue but not triage or admin', () => {
    const l = labels(['REQUESTER', 'SUPPORT_AGENT']);
    expect(l).toContain('Work queue');
    expect(l).not.toContain('Triage');
    expect(l).not.toContain('Users');
  });

  it('shows triage officers triage but not the work queue', () => {
    const l = labels(['REQUESTER', 'TRIAGE_OFFICER']);
    expect(l).toContain('Triage');
    expect(l).not.toContain('Work queue');
  });

  it('shows administrators the admin group and audit log', () => {
    expect(labels(['REQUESTER', 'ADMINISTRATOR'])).toEqual(
      expect.arrayContaining(['Users', 'Offices', 'Audit log']),
    );
    expect(isRequesterOnly([...permissionsFor(['REQUESTER', 'ADMINISTRATOR'])])).toBe(false);
  });
});
