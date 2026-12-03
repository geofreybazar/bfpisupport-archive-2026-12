import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { ApiClientError, http } from '@/service/http';
import { BulkBar, BulkResults } from './TriageControls';
import { RejectDialog } from './dialogs';

const t = (n: number) => ({ referenceNumber: `ISP-2026-00000${n}`, subject: `S${n}`, version: 1 });
const wrap = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('BulkBar (W14b)', () => {
  it('offers select-all for small filters and blocks more than 100', async () => {
    const onSelectAll = vi.fn();
    const { rerender } = render(
      <BulkBar
        selected={[t(1)]}
        total={37}
        onSelectAll={onSelectAll}
        onClear={() => {}}
        onOpen={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Select all 37 on this filter' }));
    expect(onSelectAll).toHaveBeenCalled();
    const many = Array.from({ length: 101 }, (_, i) => ({ ...t(1), referenceNumber: `R${i}` }));
    rerender(
      <BulkBar
        selected={many}
        total={500}
        onSelectAll={onSelectAll}
        onClear={() => {}}
        onOpen={() => {}}
      />,
    );
    expect(screen.getByText('Select up to 100 tickets at a time.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject…' })).toBeDisabled();
  });

  it('lists failed items and lets them be selected again', async () => {
    const onReselect = vi.fn();
    render(
      <BulkResults
        results={[
          { reference: 'A', ok: true },
          {
            reference: 'B',
            ok: false,
            code: 'TICKET_CHANGED',
            message: 'Someone else changed it.',
          },
        ]}
        onReselect={onReselect}
        onDismiss={() => {}}
      />,
    );
    expect(screen.getByText('1 ticket updated.')).toBeInTheDocument();
    expect(screen.getByText(/Someone else changed it/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Select the 1 again' }));
    expect(onReselect).toHaveBeenCalledWith(['B']);
  });
});

describe('RejectDialog (W14a)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('requires a note for "Other" and shows the conflict notice on a stale version', async () => {
    const user = userEvent.setup();
    const post = vi.spyOn(http, 'post').mockRejectedValue(
      new ApiClientError(409, {
        code: 'TICKET_CHANGED',
        message: 'changed',
        requestId: 'r',
        current: { version: 3 },
      } as never),
    );
    wrap(<RejectDialog open onOpenChange={() => {}} targets={[t(1)]} onDone={() => {}} />);
    await user.click(screen.getByRole('radio', { name: 'Other' }));
    await user.click(screen.getByRole('button', { name: 'Reject ticket' }));
    expect(screen.getByText('Tell the requester why (required for "Other").')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox', { name: /Note to the requester/ }), 'Moved to HR.');
    await user.click(screen.getByRole('button', { name: 'Reject ticket' }));
    expect(
      await screen.findByText('This ticket changed while you were working.'),
    ).toBeInTheDocument();

    // After reviewing, the retry sends the ticket's current version.
    await user.click(screen.getByRole('button', { name: 'Review the latest' }));
    await user.click(screen.getByRole('button', { name: 'Reject ticket' }));
    expect(post).toHaveBeenLastCalledWith(
      '/tickets/ISP-2026-000001/actions/reject',
      expect.objectContaining({ expectedVersion: 3, reason: 'OTHER', note: 'Moved to HR.' }),
    );
  });
});
