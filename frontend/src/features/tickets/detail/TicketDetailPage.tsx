import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addMessageInput,
  type Page,
  type RejectionReason,
  type TicketAttachmentDto,
  type TicketDetailRequester,
  type TimelineItem,
} from '@isupport/shared';
import { ChevronLeft, Paperclip, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { DataView } from '@/components/common/DataView';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { FileUpload } from '@/components/common/FileUpload';
import { FormField } from '@/components/common/FormField';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Time } from '@/components/common/Time';
import { cn } from '@/lib/utils';
import { http } from '@/service/http';
import { errorsFrom, toSummary } from '@/features/auth/pages/form-errors';
import { NotFoundPage } from '@/pages/system/SystemPages';
import { ApiClientError } from '@/service/http';
import { formatSize } from '@/components/common/file-rules';
import { isStaffView, ticketKey, useTicket } from '../api';
import { StaffDetail } from './staff/StaffDetail';
import { eventText } from '../timeline-text';
import { ReadOnlyBanner, ResolvedBanner } from './requester/ResolvedBanner';

const CLOSED = ['CLOSED', 'REJECTED'];
const REJECTION_LABELS: Record<RejectionReason, string> = {
  DUPLICATE: 'It duplicates another ticket.',
  OUT_OF_SCOPE: 'It is not an ICT system or support matter.',
  INSUFFICIENT_INFORMATION: 'There was not enough information to act on it.',
  SPAM: 'It looked like spam or a test.',
  OTHER: 'See the note below.',
};

function Files({ files }: { files: TicketAttachmentDto[] }) {
  if (!files.length) return null;
  return (
    <ul aria-label="Attachments" className="flex flex-wrap gap-2">
      {files.map((f) => (
        <li key={f.id}>
          <a
            href={`/api/v1/attachments/${f.id}/download`}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-sm text-navy-700 hover:bg-slate-50"
          >
            <Paperclip aria-hidden className="size-3.5" />
            {f.name}
            <span className="text-slate-600">({formatSize(f.sizeBytes)})</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** S05 requester ticket detail, mobile first (W4, FR-007–FR-009, FR-069a). */
export function TicketDetailPage() {
  const { ref = '' } = useParams();
  const ticket = useTicket(ref);
  if (ticket.error instanceof ApiClientError && ticket.error.status === 404)
    return <NotFoundPage />;
  return (
    <DataView
      label="this ticket"
      isLoading={ticket.isLoading}
      error={ticket.error}
      data={ticket.data}
      onRetry={() => void ticket.refetch()}
    >
      {(t) => (isStaffView(t) ? <StaffDetail t={t} /> : <Detail t={t} />)}
    </DataView>
  );
}

function Detail({ t }: { t: TicketDetailRequester }) {
  const ref = t.referenceNumber;
  const [copied, setCopied] = useState(false);
  const timeline = useQuery({
    queryKey: [...ticketKey(ref), 'timeline'],
    // shortcut: first 100 entries; page the timeline when tickets get that long.
    queryFn: async () =>
      (
        await http.get<Page<TimelineItem>>(`/tickets/${ref}/timeline`, {
          params: { pageSize: 100 },
        })
      ).data,
  });
  const closed = CLOSED.includes(t.status);

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-4">
      <Link
        to="/my-tickets"
        className="inline-flex items-center gap-1 text-navy-700 hover:underline"
      >
        <ChevronLeft aria-hidden className="size-4" /> My tickets
      </Link>
      <p className="flex items-center gap-2 font-mono text-slate-700">
        {ref}
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            void navigator.clipboard?.writeText(ref).then(
              () => setCopied(true),
              () => undefined,
            )
          }
        >
          {copied ? 'Copied' : 'Copy'}
          <span className="sr-only"> reference number</span>
        </Button>
      </p>
      <PageHeader title={t.subject} />
      <div className="-mt-4 flex flex-wrap items-center gap-3">
        <StatusBadge status={t.status} audience="requester" />
        <span className="text-slate-700">
          {t.team ? `Support team: ${t.team.name}` : 'Waiting for a support team'}
        </span>
      </div>
      {t.status === 'PENDING_USER_RESPONSE' && (
        <p
          role="note"
          className="flex gap-2 rounded-lg border border-warning-200 bg-warning-50 p-3"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning-700" />
          Support asked you a question. Reply below.
        </p>
      )}
      {t.status === 'REJECTED' && (
        <section
          aria-labelledby="rejected-h"
          className="rounded-lg border border-slate-300 bg-slate-50 p-4"
        >
          <h2 id="rejected-h" className="font-semibold">
            This ticket was not accepted
          </h2>
          <p className="mt-1">
            Reason: {t.rejectionReason ? REJECTION_LABELS[t.rejectionReason] : 'Not given'}
          </p>
          {t.duplicateOf && (
            <p className="mt-1">
              The same concern is being handled under{' '}
              <Link to={`/tickets/${t.duplicateOf}`} className="font-mono text-navy-700 underline">
                {t.duplicateOf}
              </Link>
              .
            </p>
          )}
          {t.rejectionNote && (
            <p className="mt-1 whitespace-pre-wrap">
              <span className="text-slate-600">Note from support: </span>
              {t.rejectionNote}
            </p>
          )}
        </section>
      )}
      {t.status === 'RESOLVED' && <ResolvedBanner t={t} />}
      {t.status === 'CLOSED' && t.resolutionSummary && (
        <section className="rounded-lg border border-success-200 bg-success-50 p-4">
          <h2 className="font-semibold">How it was resolved</h2>
          <p className="mt-1 whitespace-pre-wrap">{t.resolutionSummary}</p>
        </section>
      )}
      {t.relatedTo && (
        <p className="text-slate-700">
          Follow-up to{' '}
          <Link to={`/tickets/${t.relatedTo}`} className="font-mono text-navy-700 underline">
            {t.relatedTo}
          </Link>
          .
        </p>
      )}

      <details className="rounded-lg border border-slate-200 bg-white p-4" open>
        <summary className="cursor-pointer font-semibold">Details</summary>
        <dl className="mt-3 grid gap-2 sm:grid-cols-[8rem_1fr]">
          <dt className="text-slate-600">Type</dt>
          <dd>{t.category.name}</dd>
          <dt className="text-slate-600">System</dt>
          <dd>{t.system?.name ?? 'Not sure'}</dd>
          <dt className="text-slate-600">Submitted</dt>
          <dd>
            <Time value={t.submittedAt} />
          </dd>
        </dl>
        <h3 className="mt-4 font-medium">Description</h3>
        {/* Plain text, rendered as text (XSS, contracts/conventions.md). */}
        <p className="mt-1 whitespace-pre-wrap break-words">{t.description}</p>
        <div className="mt-3">
          <Files files={t.attachments} />
        </div>
      </details>

      <section aria-labelledby="activity-h" className="space-y-3">
        <h2 id="activity-h" className="text-lg font-semibold">
          Activity
        </h2>
        <DataView
          label="the activity"
          isLoading={timeline.isLoading}
          error={timeline.error}
          data={timeline.data}
          onRetry={() => void timeline.refetch()}
        >
          {(page) => (
            <ol className="space-y-3">
              {page.items.map((i) =>
                i.type === 'message' ? (
                  <li
                    key={i.id}
                    className={cn(
                      'rounded-lg border p-3',
                      i.mine ? 'border-slate-200 bg-white' : 'border-navy-100 bg-navy-50',
                    )}
                  >
                    <p className="text-sm text-slate-600">
                      <span className="font-medium text-slate-900">{i.author}</span> ·{' '}
                      <Time value={i.at} relative />
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words">{i.body}</p>
                    <div className="mt-2">
                      <Files files={i.attachments} />
                    </div>
                  </li>
                ) : (
                  <li key={i.id} className="flex gap-2 px-3 text-sm text-slate-600">
                    <span aria-hidden>○</span>
                    <span>
                      {eventText(i)} · <Time value={i.at} relative />
                    </span>
                  </li>
                ),
              )}
            </ol>
          )}
        </DataView>
      </section>

      {closed ? <ReadOnlyBanner t={t} /> : <ReplyBox reference={ref} />}
    </div>
  );
}

function ReplyBox({ reference }: { reference: string }) {
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<{ ids: string[]; busy: boolean }>({ ids: [], busy: false });
  // Remounting FileUpload clears its list after a sent reply.
  const [round, setRound] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setAttempt((a) => a + 1);
    setSent(false);
    const parsed = addMessageInput.safeParse({
      kind: 'PUBLIC_REPLY',
      body,
      attachmentIds: files.ids,
    });
    const local: Record<string, string> = {};
    if (!parsed.success) local['reply'] = 'Write your reply first.';
    if (files.busy) local['attachments'] = 'Wait for your files to finish uploading.';
    setErrors(local);
    if (!parsed.success || Object.keys(local).length) return;
    setBusy(true);
    try {
      await http.post(`/tickets/${reference}/messages`, parsed.data);
      setBody('');
      setFiles({ ids: [], busy: false });
      setRound((r) => r + 1);
      setSent(true);
      await qc.invalidateQueries({ queryKey: ticketKey(reference) });
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'We could not send your reply. Try again.');
      setErrors(page ? { reply: page } : { attachments: Object.values(fields)[0] ?? '' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={send}
      aria-label="Reply"
      className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
    >
      <ErrorSummary errors={toSummary(errors)} focusKey={attempt} />
      <FormField name="reply" label="Your reply" error={errors['reply']}>
        <Textarea
          rows={3}
          maxLength={5000}
          placeholder="Write a reply…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </FormField>
      <FileUpload
        key={round}
        error={errors['attachments']}
        onChange={(ids, uploading) => setFiles({ ids, busy: uploading })}
      />
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={busy}>
        {busy ? 'Sending…' : 'Send reply'}
      </Button>
      {sent && (
        <p role="status" className="text-success-700">
          Reply sent.
        </p>
      )}
    </form>
  );
}
