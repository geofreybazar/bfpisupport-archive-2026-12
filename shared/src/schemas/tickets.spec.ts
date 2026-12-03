import { describe, expect, it } from 'vitest';
import { createTicketInput } from './tickets.js';

describe('createTicketInput (FR-001)', () => {
  const ok = {
    categoryId: 1,
    systemId: null,
    subject: '  Printer stuck  ',
    description: 'It will not print at all.',
  };

  it('trims text and defaults attachments', () => {
    expect(createTicketInput.parse(ok)).toEqual({
      ...ok,
      subject: 'Printer stuck',
      attachmentIds: [],
    });
  });

  it('gives each field a plain-language error', () => {
    const r = createTicketInput.safeParse({ ...ok, subject: 'Hi', description: 'short' });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['subject', 'Enter at least 5 characters for the subject.'],
      ['description', 'Enter at least 10 characters for the description.'],
    ]);
  });

  it('rejects server-owned fields such as requesterId and status', () => {
    expect(createTicketInput.safeParse({ ...ok, requesterId: 'x' }).success).toBe(false);
    expect(createTicketInput.safeParse({ ...ok, status: 'CLOSED' }).success).toBe(false);
  });
});
