import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataView } from './DataView';
import { ApiClientError } from '@/service/http';

const base = {
  label: 'tickets',
  children: (d: string[]) => (
    <ul>
      {d.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  ),
};

describe('DataView', () => {
  it('shows a busy skeleton while loading', () => {
    render(<DataView {...base} isLoading error={null} data={undefined} />);
    expect(screen.getByLabelText('Loading tickets')).toHaveAttribute('aria-busy', 'true');
  });

  it('shows an error with retry and the support reference', async () => {
    const onRetry = vi.fn();
    const error = new ApiClientError(500, { code: 'INTERNAL', message: 'x', requestId: 'req-123' });
    render(
      <DataView {...base} isLoading={false} error={error} data={undefined} onRetry={onRetry} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('We could not load tickets');
    expect(screen.getByText(/req-123/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('shows the empty state', () => {
    render(
      <DataView
        {...base}
        isLoading={false}
        error={null}
        data={[]}
        isEmpty={(d) => d.length === 0}
        empty={<p>No tickets yet</p>}
      />,
    );
    expect(screen.getByText('No tickets yet')).toBeInTheDocument();
  });

  it('renders the data on success', () => {
    render(
      <DataView
        {...base}
        isLoading={false}
        error={null}
        data={['ISP-2026-000001']}
        isEmpty={(d) => d.length === 0}
      />,
    );
    expect(screen.getByText('ISP-2026-000001')).toBeInTheDocument();
  });
});
