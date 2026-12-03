import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { CircleCheck } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { PageHeader } from '@/components/common/PageHeader';
import { useTicket } from '../api';

/** W2 submission confirmation: the reference number and what happens next (FR-004, FR-006). */
export function SubmittedPage() {
  const { ref = '' } = useParams();
  const ticket = useTicket(ref);
  const [copied, setCopied] = useState(false);
  const team = ticket.data?.team?.name;

  return (
    <div className="mx-auto max-w-xl space-y-6 text-center">
      <CircleCheck aria-hidden className="mx-auto size-12 text-success-700" />
      <PageHeader title="Ticket submitted" />
      <div className="space-y-2">
        <p>Your reference number is</p>
        <p className="flex items-center justify-center gap-2">
          <span className="font-mono text-2xl font-semibold" data-testid="reference-number">
            {ref}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              void navigator.clipboard?.writeText(ref).then(
                () => setCopied(true),
                () => undefined,
              )
            }
          >
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </p>
        <p className="text-slate-600">Keep this number. Support may ask for it.</p>
      </div>
      <section
        aria-labelledby="next-h"
        className="rounded-lg border border-slate-200 bg-white p-5 text-left"
      >
        <h2 id="next-h" className="mb-3 font-semibold">
          What happens next
        </h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            {ticket.isLoading
              ? 'Your ticket is being routed.'
              : team
                ? `Your ticket goes to the ${team}.`
                : 'A triage officer reviews your ticket and sends it to the right team.'}
          </li>
          <li>You'll be notified here and by email when there's an update.</li>
          <li>If support needs more information, you'll see "Waiting for your reply".</li>
        </ol>
      </section>
      <div className="flex flex-wrap justify-center gap-2">
        <Link to={`/tickets/${ref}`} className={buttonVariants()}>
          View ticket
        </Link>
        <Link to="/tickets/new" className={buttonVariants({ variant: 'secondary' })}>
          Submit another
        </Link>
        <Link to="/" className={buttonVariants({ variant: 'secondary' })}>
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
