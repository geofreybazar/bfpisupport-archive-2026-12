import { describe, expect, it } from 'vitest';
import { bulkRejectInput, rejectInput, ticketListQuery } from './workflow.js';

describe('workflow schemas (FR-020–FR-024)', () => {
  it('requires the original reference for a duplicate, normalised to upper case', () => {
    expect(
      rejectInput.safeParse({ expectedVersion: 1, reason: 'DUPLICATE' }).error?.issues[0]?.path,
    ).toEqual(['duplicateOfReference']);
    expect(
      rejectInput.parse({
        expectedVersion: 1,
        reason: 'DUPLICATE',
        duplicateOfReference: 'isp-2026-000123',
      }).duplicateOfReference,
    ).toBe('ISP-2026-000123');
  });

  it('requires a note for the reason Other (PO decision 2026-12-03)', () => {
    const r = rejectInput.safeParse({ expectedVersion: 1, reason: 'OTHER' });
    expect(r.error?.issues[0]?.path).toEqual(['note']);
    expect(
      rejectInput.safeParse({ expectedVersion: 1, reason: 'OTHER', note: 'Moved to HR.' }).success,
    ).toBe(true);
    expect(
      bulkRejectInput.safeParse({
        items: [{ reference: 'ISP-2026-000001', expectedVersion: 1 }],
        reason: 'OTHER',
      }).success,
    ).toBe(false);
    expect(rejectInput.safeParse({ expectedVersion: 1, reason: 'SPAM' }).success).toBe(true);
  });

  it('caps bulk actions at 100 tickets', () => {
    const items = Array.from({ length: 101 }, (_, i) => ({
      reference: `ISP-2026-${String(i + 1).padStart(6, '0')}`,
      expectedVersion: 1,
    }));
    expect(bulkRejectInput.safeParse({ items, reason: 'SPAM' }).success).toBe(false);
    expect(bulkRejectInput.safeParse({ items: items.slice(0, 100), reason: 'SPAM' }).success).toBe(
      true,
    );
  });

  it('reads list filters from comma lists or repeated keys', () => {
    const q = ticketListQuery.parse({
      preset: 'triage',
      status: 'SUBMITTED,ASSIGNED',
      priority: ['HIGH'],
    });
    expect(q).toMatchObject({
      preset: 'triage',
      status: ['SUBMITTED', 'ASSIGNED'],
      priority: ['HIGH'],
    });
    expect(q.sort).toEqual({ field: 'updatedAt', direction: 'desc' });
    expect(ticketListQuery.safeParse({ status: 'NOPE' }).success).toBe(false);
  });
});
