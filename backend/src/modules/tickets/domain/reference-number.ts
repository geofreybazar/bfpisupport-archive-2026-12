import { manilaYear } from '@isupport/shared';
import type { Tx } from '../../../prisma/prisma.service.js';

/** `ISP-2026-000123` (FR-004). More than 999,999 tickets in a year simply widens the number. */
export function formatReference(year: number, n: number): string {
  return `ISP-${year}-${String(n).padStart(6, '0')}`;
}

/**
 * The next reference for the Manila year at `at` (R-10). Runs inside the submission transaction, so a
 * rollback also rolls back the counter: no gaps, no duplicates under concurrency (row lock on the year).
 */
export async function nextReferenceNumber(tx: Tx, at: Date): Promise<string> {
  const year = manilaYear(at);
  const [row] = await tx.$queryRaw<{ lastValue: number }[]>`
    INSERT INTO "TicketNumberCounter" ("year", "lastValue") VALUES (${year}, 1)
    ON CONFLICT ("year") DO UPDATE SET "lastValue" = "TicketNumberCounter"."lastValue" + 1
    RETURNING "lastValue"`;
  return formatReference(year, row!.lastValue);
}
