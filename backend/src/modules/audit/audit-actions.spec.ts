import { AUDIT_ACTIONS } from '@isupport/shared';
import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../generated/prisma/enums.js';

describe('AUDIT_ACTIONS', () => {
  it('mirrors the database enum exactly, so the audit filter lists every action', () => {
    expect([...AUDIT_ACTIONS].sort()).toEqual(Object.values(AuditAction).sort());
  });
});
