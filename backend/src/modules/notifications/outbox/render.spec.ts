import { describe, expect, it } from 'vitest';
import { renderEmail } from './render.js';

describe('renderEmail (W15c, FR-042)', () => {
  it('renders the reference, event, status and link, escaping HTML', () => {
    const m = renderEmail('TICKET_PUBLIC_REPLY', {
      referenceNumber: 'ISP-2026-000123',
      event: 'Support replied',
      category: 'Bug <script>',
      status: 'Being worked on',
      link: 'https://x/tickets/ISP-2026-000123',
    });
    expect(m.subject).toBe('[iSUPPORT] ISP-2026-000123: Support replied');
    expect(m.text).toContain('View the ticket: https://x/tickets/ISP-2026-000123');
    expect(m.html).toContain('Bug &lt;script&gt;');
    expect(m.html).not.toContain('<script>');
  });

  it('renders an account link email without ticket lines', () => {
    const m = renderEmail('ACCOUNT_PASSWORD_RESET_LINK', {
      event: 'Reset your iSUPPORT password',
      link: 'https://x/reset-password/abc',
    });
    expect(m.subject).toBe('[iSUPPORT] Reset your iSUPPORT password');
    expect(m.text).toContain('https://x/reset-password/abc');
    expect(m.text).not.toContain('Ticket');
  });
});
