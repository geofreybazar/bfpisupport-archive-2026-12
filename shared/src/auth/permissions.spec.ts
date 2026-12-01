import { describe, expect, it } from 'vitest';
import { ROLES } from '../enums.js';
import { PERMISSIONS, ROLE_PERMISSIONS, permissionsFor } from './permissions.js';

describe('ROLE_PERMISSIONS', () => {
  it('defines every role', () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual([...ROLES].sort());
  });

  it('grants every permission to at least one role', () => {
    const granted = new Set(Object.values(ROLE_PERMISSIONS).flat());
    expect(PERMISSIONS.filter((p) => !granted.has(p))).toEqual([]);
  });

  it('gives every role the requester basics', () => {
    for (const role of ROLES) {
      expect(ROLE_PERMISSIONS[role]).toEqual(
        expect.arrayContaining(['ticket.create', 'ticket.attach', 'ticket.read.own']),
      );
    }
  });

  it('keeps internal notes away from requesters and read-only roles', () => {
    for (const role of ['REQUESTER', 'MANAGEMENT', 'AUDITOR', 'ADMINISTRATOR'] as const) {
      expect(ROLE_PERMISSIONS[role]).not.toContain('ticket.message.internal');
    }
  });

  it('limits redaction to administrators and team leads (PO-4)', () => {
    const redactors = ROLES.filter((r) => ROLE_PERMISSIONS[r].includes('content.redact'));
    expect(redactors.sort()).toEqual(['ADMINISTRATOR', 'TEAM_LEAD']);
  });

  it('unions permissions across roles', () => {
    const p = permissionsFor(['REQUESTER', 'AUDITOR']);
    expect(p.has('audit.read')).toBe(true);
    expect(p.has('ticket.create')).toBe(true);
    expect(p.has('admin.users')).toBe(false);
  });
});
