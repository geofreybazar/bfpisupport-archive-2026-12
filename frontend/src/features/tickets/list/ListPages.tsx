import { TicketList } from './TicketList';

/** Work queue: my tickets and my team's (FR-020). */
export function WorkQueuePage() {
  return (
    <TicketList
      title="Work queue"
      presets={[
        { preset: 'queue_me', label: 'Assigned to me' },
        { preset: 'queue_team', label: 'My team' },
      ]}
      empty="Nothing in this queue. New work appears here when it is assigned."
    />
  );
}

/** Tickets with no team yet, or flagged for review (FR-020, FR-023). */
export function TriagePage() {
  return (
    <TicketList
      title="Triage"
      presets={[{ preset: 'triage', label: 'Triage' }]}
      triage
      empty="No tickets are waiting for triage."
    />
  );
}

/** Every ticket in the user's scope (FR-052). */
export function AllTicketsPage() {
  return (
    <TicketList
      title="All tickets"
      presets={[{ preset: 'all', label: 'All' }]}
      empty="No tickets in your scope yet."
    />
  );
}
