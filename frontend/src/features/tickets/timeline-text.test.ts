import type { TimelineItem } from '@isupport/shared';
import { eventText } from './timeline-text';

const ev = (eventType: string, data = {}, toStatus: string | null = null) =>
  ({
    type: 'event',
    id: '1',
    at: '',
    eventType,
    fromStatus: null,
    toStatus,
    actor: 'iSUPPORT',
    data,
  }) as Extract<TimelineItem, { type: 'event' }>;

describe('eventText', () => {
  it('says where the ticket went and its status in requester words', () => {
    expect(eventText(ev('ROUTED', { teamName: 'ICT Systems Team' }))).toBe(
      'Sent to ICT Systems Team',
    );
    expect(eventText(ev('ROUTED', { triage: true }))).toBe('Sent to triage for review');
    expect(eventText(ev('STATUS_CHANGED', {}, 'PENDING_USER_RESPONSE'))).toMatch(/^Status: /);
    expect(eventText(ev('SUBMITTED'))).toBe('Ticket submitted');
  });
});
