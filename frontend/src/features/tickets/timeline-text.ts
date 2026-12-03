import { TICKET_STATUS_META, type TimelineItem } from '@isupport/shared';

type EventItem = Extract<TimelineItem, { type: 'event' }>;

/** Plain-language history lines for the requester timeline (FR-008, W4). */
export function eventText(e: EventItem): string {
  const status = (s: EventItem['toStatus']) => (s ? TICKET_STATUS_META[s].requesterLabel : '');
  const team = typeof e.data['teamName'] === 'string' ? e.data['teamName'] : null;
  switch (e.eventType) {
    case 'SUBMITTED':
      return 'Ticket submitted';
    case 'ROUTED':
      return team ? `Sent to ${team}` : 'Sent to triage for review';
    case 'ASSIGNED':
    case 'REASSIGNED':
      return team ? `Assigned to ${team}` : 'Assigned to support';
    case 'STATUS_CHANGED':
      return `Status: ${status(e.toStatus)}`;
    case 'PRIORITY_CHANGED':
      return 'Priority updated';
    case 'CATEGORY_CHANGED':
    case 'SYSTEM_CHANGED':
      return 'Details updated by support';
    case 'ESCALATED':
      return 'Escalated for faster handling';
    case 'REOPENED':
      return 'Ticket reopened';
    case 'AUTO_CLOSED':
      return 'Closed automatically';
    case 'LINKED':
      return 'Linked to another ticket';
    case 'REDACTED':
      return 'Some content was removed';
    default:
      return 'Ticket updated';
  }
}
