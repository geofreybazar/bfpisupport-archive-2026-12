import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { RequesterDashboard, TicketSummaryRequester } from '@isupport/shared';
import { RequesterView } from './RequesterDashboard';

const ticket = (ref: string, status: TicketSummaryRequester['status']) =>
  ({
    referenceNumber: ref,
    subject: `Subject ${ref}`,
    status,
    category: { name: 'Access' },
    system: null,
    updatedAt: new Date().toISOString(),
  }) as unknown as TicketSummaryRequester;

const data: RequesterDashboard = {
  waiting: {
    count: 1,
    listQuery: { status: 'PENDING_USER_RESPONSE' },
    items: [ticket('ISP-2026-000002', 'PENDING_USER_RESPONSE')],
  },
  open: { count: 3, listQuery: { status: 'SUBMITTED,ASSIGNED' }, items: [] },
  resolved: { count: 0, listQuery: { status: 'RESOLVED' }, items: [] },
  closedThisYear: {
    count: 9,
    listQuery: { status: 'CLOSED', from: '2026-01-01', to: '2026-12-31' },
  },
};

describe('RequesterView (T136, US8 scenario 1)', () => {
  it('puts the ticket waiting for a reply first, and links each count to My tickets', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <RequesterView d={data} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const first = screen.getAllByRole('heading', { level: 2 })[0]!;
    expect(first).toHaveTextContent('Waiting for your reply (1)');
    const waiting = first.closest('section')!;
    expect(within(waiting).getByRole('link', { name: 'Reply to ISP-2026-000002' })).toHaveAttribute(
      'href',
      '/tickets/ISP-2026-000002',
    );
    expect(screen.getByRole('link', { name: /Closed this year\s*9/ })).toHaveAttribute(
      'href',
      '/my-tickets?status=CLOSED&from=2026-01-01&to=2026-12-31',
    );
    expect(screen.getByRole('link', { name: /^Open\s*3/ })).toHaveAttribute(
      'href',
      '/my-tickets?status=SUBMITTED%2CASSIGNED',
    );
  });
});
