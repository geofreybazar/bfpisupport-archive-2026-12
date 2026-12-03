import { describe, expect, it, vi } from 'vitest';
import { formatReference, nextReferenceNumber } from './reference-number.js';

describe('reference numbers (FR-004, R-10)', () => {
  it('formats ISP-YYYY-NNNNNN with six zero-padded digits', () => {
    expect(formatReference(2026, 123)).toBe('ISP-2026-000123');
    expect(formatReference(2027, 1)).toBe('ISP-2027-000001');
    expect(formatReference(2026, 999_999)).toBe('ISP-2026-999999');
  });

  it('keeps counting past six digits rather than wrapping', () => {
    expect(formatReference(2026, 1_000_000)).toBe('ISP-2026-1000000');
  });

  it('upserts the counter for the Manila year inside the given transaction', async () => {
    const queryRaw = vi.fn().mockResolvedValue([{ lastValue: 42 }]);
    const tx = { $queryRaw: queryRaw } as never;
    // 31 Dec 2026 16:30 UTC is 1 Jan 2027 00:30 in Manila: the new year has started.
    expect(await nextReferenceNumber(tx, new Date('2026-12-31T16:30:00Z'))).toBe('ISP-2027-000042');
    expect(queryRaw.mock.calls[0]!.slice(1)).toEqual([2027]);
    // 31 Dec 2026 15:59 UTC is still 2026 in Manila.
    await nextReferenceNumber(tx, new Date('2026-12-31T15:59:00Z'));
    expect(queryRaw.mock.calls[1]!.slice(1)).toEqual([2026]);
  });
});
