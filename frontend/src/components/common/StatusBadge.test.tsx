import { render, screen } from '@testing-library/react';
import { TICKET_STATUSES, PRIORITIES, TICKET_STATUS_META, PRIORITY_META } from '@isupport/shared';
import { StatusBadge } from './StatusBadge';
import { PriorityBadge } from './PriorityBadge';

describe('StatusBadge', () => {
  it.each(TICKET_STATUSES)('shows text and an icon for %s', (status) => {
    const { container } = render(<StatusBadge status={status} />);
    expect(screen.getByText(TICKET_STATUS_META[status].label)).toBeInTheDocument();
    expect(container.querySelector('svg[aria-hidden]')).not.toBeNull();
  });

  it('uses the requester wording for requesters', () => {
    render(<StatusBadge status="PENDING_USER_RESPONSE" audience="requester" />);
    expect(screen.getByText('Waiting for your reply')).toBeInTheDocument();
  });
});

describe('PriorityBadge', () => {
  it.each(PRIORITIES)('shows text and an icon for %s', (priority) => {
    const { container } = render(<PriorityBadge priority={priority} />);
    expect(screen.getByText(PRIORITY_META[priority].label)).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('says "Not set" before triage', () => {
    render(<PriorityBadge priority={null} />);
    expect(screen.getByText('Not set')).toBeInTheDocument();
  });
});
