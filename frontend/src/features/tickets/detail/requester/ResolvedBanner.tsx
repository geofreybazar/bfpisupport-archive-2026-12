import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { formatManila, type TicketDetailRequester } from '@isupport/shared';
import { CircleCheck, Lock } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/common/FormField';
import { ticketKey } from '../../api';
import { postAction } from '../../triage/actions';

/** US4: Resolved → confirm or "Still a problem" within the window; afterwards, a related ticket (FR-032). */
export function ResolvedBanner({ t }: { t: TicketDetailRequester }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Read the clock once per mount (render must stay pure); the server re-checks the window anyway.
  const [now] = useState(() => Date.now());
  const canReopen = !!t.reopenUntil && now < new Date(t.reopenUntil).getTime();
  // The banner also sits on the requester dashboard (T136), whose counts change with it.
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ticketKey(t.referenceNumber) }),
      qc.invalidateQueries({ queryKey: ['dashboards'] }),
    ]);

  const run = async (action: 'confirm' | 'reopen', body: object = {}) => {
    setBusy(true);
    setError(undefined);
    const r = await postAction(`/tickets/${t.referenceNumber}/actions/${action}`, {
      expectedVersion: t.version,
      ...body,
    });
    setBusy(false);
    if (r.ok) {
      setOpen(false);
      return void refresh();
    }
    setError(
      'changed' in r
        ? 'This ticket changed a moment ago. Check the latest below and try again.'
        : (r.message ?? Object.values(r.fields)[0]),
    );
    await refresh();
  };

  const reopen = (e: FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return setError('Tell support what is still wrong.');
    void run('reopen', { reason: reason.trim() });
  };

  return (
    <section
      aria-labelledby="resolved-h"
      className="space-y-3 rounded-lg border border-success-200 bg-success-50 p-4"
    >
      <h2 id="resolved-h" className="flex items-center gap-2 font-semibold">
        <CircleCheck aria-hidden className="size-5 text-success-700" />
        Support marked this resolved
      </h2>
      {t.resolutionSummary && <p className="whitespace-pre-wrap">{t.resolutionSummary}</p>}
      {error && !open && (
        <p role="alert" className="text-danger-700">
          {error}
        </p>
      )}
      {canReopen ? (
        <>
          <p className="text-slate-700">
            Is it fixed? If you do nothing, it closes on its own. You can reopen it until{' '}
            {formatManila(new Date(t.reopenUntil!))}.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void run('confirm')} disabled={busy}>
              Confirm fixed
            </Button>
            <Button variant="secondary" onClick={() => setOpen(true)} disabled={busy}>
              Still a problem
            </Button>
          </div>
        </>
      ) : (
        <p className="text-slate-700">
          The time to reopen this ticket has passed. If the problem is back,{' '}
          <Link
            to={`/tickets/new?relatedTo=${t.referenceNumber}`}
            className="text-navy-700 underline"
          >
            create a related ticket
          </Link>
          .
        </p>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form noValidate onSubmit={reopen} className="grid gap-5">
            <DialogHeader>
              <DialogTitle>Still a problem?</DialogTitle>
              <DialogDescription>
                The ticket goes back to the same support person with your note.
              </DialogDescription>
            </DialogHeader>
            <FormField name="reopenReason" label="What is still wrong?" required error={error}>
              <Textarea
                rows={4}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                Reopen ticket
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Closed and Rejected tickets are read-only (FR-034); a closed one can be followed up. */
export function ReadOnlyBanner({ t }: { t: TicketDetailRequester }) {
  return (
    <p className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-slate-700">
      <Lock aria-hidden className="size-4" />
      This ticket is {t.status === 'CLOSED' ? 'closed' : 'not accepted'}, so you can't reply.
      {t.status === 'CLOSED' ? (
        <Link
          to={`/tickets/new?relatedTo=${t.referenceNumber}`}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          Create related ticket
        </Link>
      ) : (
        <Link to="/tickets/new" className="text-navy-700 underline">
          Submit a new ticket
        </Link>
      )}
    </p>
  );
}
