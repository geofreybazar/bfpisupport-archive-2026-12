import { describe, expect, it } from 'vitest';
import { buildEmailPayload } from './email-payload.js';

describe('buildEmailPayload (FR-042)', () => {
  it('keeps only the allow-listed fields, whatever the ticket carries', () => {
    const ticket = {
      referenceNumber: 'ISP-2026-000123',
      categoryNameSnapshot: 'System Bug / Error',
      status: 'IN_PROGRESS',
      subject: 'My password is Hunter2',
      description: 'Secret details',
      requester: { firstName: 'Ana' },
    } as const;
    const payload = buildEmailPayload('TICKET_PUBLIC_REPLY', ticket, 'https://isupport.example');
    expect(payload).toEqual({
      referenceNumber: 'ISP-2026-000123',
      event: 'Support replied',
      category: 'System Bug / Error',
      status: 'Being worked on',
      link: 'https://isupport.example/tickets/ISP-2026-000123',
    });
    expect(JSON.stringify(payload)).not.toMatch(/Hunter2|Secret|Ana/);
  });
});
