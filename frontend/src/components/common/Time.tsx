import { formatManila } from '@isupport/shared';
import { formatDistanceToNowStrict } from 'date-fns';

/**
 * Every timestamp shown to users (NFR-007, design-system §8): absolute "23 Nov 2026, 2:15 PM" in PHT,
 * or relative "2 hours ago" with the exact PHT time on hover and focus.
 */
export function Time({ value, relative = false }: { value: string | Date; relative?: boolean }) {
  const date = typeof value === 'string' ? new Date(value) : value;
  const absolute = `${formatManila(date)} PHT`;
  return (
    <time
      dateTime={date.toISOString()}
      title={relative ? absolute : undefined}
      tabIndex={relative ? 0 : undefined}
    >
      {relative ? `${formatDistanceToNowStrict(date)} ago` : absolute}
    </time>
  );
}
