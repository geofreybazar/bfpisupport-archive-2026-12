import { TICKET_STATUS_META, type NotificationType, type TicketStatus } from '@isupport/shared';
import { EVENT_LABELS } from './notification-text.js';

/** The only fields an email may carry (FR-042). Built field by field, so nothing else can leak in. */
export interface TicketEmailPayload {
  referenceNumber: string;
  event: string;
  category: string;
  status: string;
  link: string;
}

export function buildEmailPayload(
  type: NotificationType,
  t: { referenceNumber: string; categoryNameSnapshot: string; status: TicketStatus | string },
  origin: string,
): TicketEmailPayload {
  return {
    referenceNumber: t.referenceNumber,
    event: EVENT_LABELS[type],
    category: t.categoryNameSnapshot,
    status: TICKET_STATUS_META[t.status as TicketStatus]?.requesterLabel ?? '',
    link: `${origin}/tickets/${t.referenceNumber}`,
  };
}
