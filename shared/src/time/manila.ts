// Asia/Manila is UTC+8 with no daylight saving time, so plain offset arithmetic is exact (R-16).
export const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const formatter = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** Display format for every timestamp shown to users (NFR-007). */
export function formatManila(date: Date): string {
  return formatter.format(date);
}

/** The calendar year in Manila at the given instant (reference numbers, FR-004). */
export function manilaYear(date: Date): number {
  return new Date(date.getTime() + MANILA_OFFSET_MS).getUTCFullYear();
}

/** Adds exact 24-hour days. Day periods (reopen window, auto-close) use exact durations (R-16). */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
