import { describe, expect, it, vi } from 'vitest';
import { auditChanges, auditSnapshot, recordAudit } from './audit.writer.js';
import type { Tx } from '../../prisma/prisma.service.js';

const user = {
  id: 'u1',
  email: 'a@bfp.gov.ph',
  firstName: 'Ana',
  passwordHash: '$2b$12$secret',
  mfaSecretEnc: 'enc',
  officeId: 3,
  deactivatedAt: new Date('2026-01-02T03:04:05Z'),
};

describe('auditSnapshot', () => {
  it('keeps only allow-listed fields, so secrets never appear', () => {
    const snap = auditSnapshot(user, ['id', 'firstName', 'officeId', 'deactivatedAt']);
    expect(snap).toEqual({
      id: 'u1',
      firstName: 'Ana',
      officeId: 3,
      deactivatedAt: '2026-01-02T03:04:05.000Z',
    });
    expect(JSON.stringify(snap)).not.toMatch(/secret|enc|\$2b/);
  });
});

describe('auditChanges', () => {
  it('returns only changed fields as before/after', () => {
    expect(
      auditChanges(user, { ...user, firstName: 'Anna', passwordHash: 'other' }, [
        'firstName',
        'officeId',
      ]),
    ).toEqual({
      before: { firstName: 'Ana' },
      after: { firstName: 'Anna' },
    });
  });
});

describe('recordAudit', () => {
  it('writes through the caller transaction', async () => {
    const create = vi.fn().mockResolvedValue({});
    const tx = { auditEntry: { create } } as unknown as Tx;
    await recordAudit(tx, {
      actorId: 'u1',
      action: 'USER_UPDATED',
      targetType: 'User',
      targetId: 'u2',
      requestId: 'r',
      before: { firstName: 'Ana' },
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'USER_UPDATED', before: { firstName: 'Ana' } }),
    });
  });
});
