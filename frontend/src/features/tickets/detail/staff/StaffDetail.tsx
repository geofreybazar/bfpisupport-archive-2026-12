import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  OPEN_TICKET_STATUSES,
  PRIORITIES,
  PRIORITY_META,
  type BulkResult,
  type Page,
  type Priority,
  type TicketAttachmentDto,
  type TimelineItem,
} from '@isupport/shared';
import { ChevronDown, Lock, Paperclip, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { DataView } from '@/components/common/DataView';
import { FileUpload } from '@/components/common/FileUpload';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Time } from '@/components/common/Time';
import { formatSize } from '@/components/common/file-rules';
import { cn } from '@/lib/utils';
import { http } from '@/service/http';
import { can, useSession } from '@/features/auth/session';
import { ticketKey, type StaffTicket } from '../../api';
import { eventText } from '../../timeline-text';
import { postAction, type ActionTarget } from '../../triage/actions';
import {
  AssignDialog,
  EscalateDialog,
  ReassignDialog,
  ReclassifyDialog,
  RedactDialog,
  RejectDialog,
  ResolveDialog,
} from '../../triage/dialogs';

type DialogKind = 'assign' | 'reassign' | 'escalate' | 'reclassify' | 'reject' | 'resolve';
type Redaction = { target: 'description' | 'message' | 'attachment'; id?: string; label: string };
const DIALOGS = {
  assign: AssignDialog,
  reassign: ReassignDialog,
  escalate: EscalateDialog,
  reclassify: ReclassifyDialog,
  reject: RejectDialog,
  resolve: ResolveDialog,
};

function Files({
  files,
  onRedact,
}: {
  files: TicketAttachmentDto[];
  onRedact?: (f: TicketAttachmentDto) => void;
}) {
  if (!files.length) return null;
  return (
    <ul aria-label="Attachments" className="flex flex-wrap gap-2">
      {files.map((f) => (
        <li key={f.id} className="inline-flex items-center gap-1">
          <a
            href={`/api/v1/attachments/${f.id}/download`}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-sm text-navy-700 hover:bg-slate-50"
          >
            <Paperclip aria-hidden className="size-3.5" />
            {f.name} <span className="text-slate-600">({formatSize(f.sizeBytes)})</span>
          </a>
          {onRedact && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${f.name}`}
              onClick={() => onRedact(f)}
            >
              <Trash2 aria-hidden />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2">
      <dt className="text-slate-600">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/** S06 staff ticket detail (W3, FR-022, FR-025, FR-041, FR-082). */
export function StaffDetail({ t }: { t: StaffTicket }) {
  const ref = t.referenceNumber;
  const qc = useQueryClient();
  const { data: me } = useSession();
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [redaction, setRedaction] = useState<Redaction | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string }>();
  const [filter, setFilter] = useState<'all' | 'messages' | 'history'>('all');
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

  const open = (OPEN_TICKET_STATUSES as readonly string[]).includes(t.status);
  const isLead = !!me && t.team?.leadUserId === me.id;
  const isAssignee = !!me && t.assignee?.id === me.id;
  const canRedact = can(me, 'content.redact') && (isLead || !!me?.roles.includes('ADMINISTRATOR'));
  const target: ActionTarget = {
    referenceNumber: ref,
    subject: t.subject,
    version: t.version,
    requesterUrgency: t.requesterUrgency,
    priority: t.priority,
  };
  const refresh = () => qc.invalidateQueries({ queryKey: ticketKey(ref) });

  /** One-click transitions (start, resume) and the priority select; conflicts show a notice. */
  const quick = async (path: string, body: object, done: string) => {
    const r = await postAction(`/tickets/${ref}/${path}`, { expectedVersion: t.version, ...body });
    setNotice(
      r.ok
        ? { tone: 'ok', text: done }
        : 'changed' in r
          ? {
              tone: 'warn',
              text: 'This ticket changed while you were working. The latest is shown below.',
            }
          : { tone: 'warn', text: r.message ?? Object.values(r.fields)[0] ?? 'That did not work.' },
    );
    await refresh();
  };

  // The primary action follows the status (W3: "Start work ▸").
  const primary =
    t.status === 'SUBMITTED' && can(me, 'ticket.assign') ? (
      <Button onClick={() => setDialog('assign')}>Assign</Button>
    ) : t.status === 'ASSIGNED' && (isAssignee || isLead) ? (
      <Button onClick={() => void quick('actions/start', {}, 'Work started.')}>Start work</Button>
    ) : t.status === 'IN_PROGRESS' && (isAssignee || isLead) ? (
      <Button onClick={() => setDialog('resolve')}>Mark resolved</Button>
    ) : t.status === 'PENDING_USER_RESPONSE' && isAssignee ? (
      <Button variant="secondary" onClick={() => void quick('actions/resume', {}, 'Work resumed.')}>
        Resume without a reply
      </Button>
    ) : null;

  const more: [string, () => void, boolean][] = [
    [
      'Reassign…',
      () => setDialog('reassign'),
      open && t.status !== 'SUBMITTED' && can(me, 'ticket.assign'),
    ],
    ['Escalate…', () => setDialog('escalate'), open && can(me, 'ticket.escalate')],
    ['Mark resolved…', () => setDialog('resolve'), t.status === 'IN_PROGRESS' && !primary],
    ['Change category or system…', () => setDialog('reclassify'), open && can(me, 'ticket.triage')],
    [
      'Reject…',
      () => setDialog('reject'),
      ['SUBMITTED', 'ASSIGNED'].includes(t.status) && can(me, 'ticket.triage'),
    ],
    [
      'Remove description…',
      () => setRedaction({ target: 'description', label: 'the description' }),
      canRedact,
    ],
  ];
  const menu = more.filter(([, , show]) => show);
  const Dialog = dialog ? DIALOGS[dialog] : null;

  const items = (timeline.data?.items ?? []).filter((i) =>
    filter === 'all' ? true : filter === 'messages' ? i.type === 'message' : i.type === 'event',
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.subject}
        breadcrumbs={[{ label: 'All tickets', to: '/tickets' }, { label: ref }]}
        actions={
          <>
            {primary}
            {menu.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-500 bg-white px-3 text-sm font-medium hover:bg-slate-50">
                  More <ChevronDown aria-hidden className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {menu.map(([label, fn]) => (
                    <DropdownMenuItem key={label} onClick={fn}>
                      {label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      />
      <div className="-mt-4 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <span className="font-mono">{ref}</span>
        <StatusBadge status={t.status} />
        <PriorityBadge priority={t.priority} />
        <span>
          Submitted <Time value={t.submittedAt} /> by {t.requester.name} · Updated{' '}
          <Time value={t.updatedAt} relative />
        </span>
      </div>
      {notice && (
        <p
          role={notice.tone === 'warn' ? 'alert' : 'status'}
          className={cn(
            'rounded-lg border p-3',
            notice.tone === 'warn'
              ? 'border-warning-200 bg-warning-50'
              : 'border-success-200 bg-success-50',
          )}
        >
          {notice.text}
        </p>
      )}
      {t.needsReassignment && (
        <p role="alert" className="rounded-lg border border-warning-200 bg-warning-50 p-3">
          The assignee can no longer work on this ticket. Reassign it.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="desc-h" className="space-y-2">
            <div className="flex items-center justify-between">
              <h2
                id="desc-h"
                className="text-sm font-semibold tracking-wide text-slate-600 uppercase"
              >
                Description
              </h2>
            </div>
            <p className="whitespace-pre-wrap break-words">{t.description}</p>
            <Files
              files={t.attachments}
              onRedact={
                canRedact
                  ? (f) => setRedaction({ target: 'attachment', id: f.id, label: f.name })
                  : undefined
              }
            />
            {t.resolutionSummary && (
              <div className="rounded-lg border border-success-200 bg-success-50 p-3">
                <h3 className="font-semibold">Resolution</h3>
                <p className="whitespace-pre-wrap">{t.resolutionSummary}</p>
              </div>
            )}
          </section>

          <section aria-labelledby="activity-h" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="activity-h"
                className="text-sm font-semibold tracking-wide text-slate-600 uppercase"
              >
                Activity
              </h2>
              <div role="group" aria-label="Show" className="flex gap-1">
                {(['all', 'messages', 'history'] as const).map((f) => (
                  <Button
                    key={f}
                    size="sm"
                    variant={filter === f ? 'default' : 'secondary'}
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                  >
                    {f[0]!.toUpperCase() + f.slice(1)}
                  </Button>
                ))}
              </div>
            </div>
            <DataView
              label="the activity"
              isLoading={timeline.isLoading}
              error={timeline.error}
              data={timeline.data}
              onRetry={() => void timeline.refetch()}
            >
              {() => (
                <ol className="space-y-3">
                  {items.map((i) =>
                    i.type === 'message' ? (
                      <li
                        key={i.id}
                        className={cn(
                          'rounded-lg border p-3',
                          i.kind === 'INTERNAL_NOTE'
                            ? 'border-warning-200 bg-warning-50'
                            : 'border-slate-200 bg-white',
                        )}
                      >
                        {i.kind === 'INTERNAL_NOTE' && (
                          <p className="mb-1 flex items-center gap-1 text-xs font-semibold tracking-wide text-warning-700 uppercase">
                            <Lock aria-hidden className="size-3.5" /> Internal · not visible to
                            requester
                          </p>
                        )}
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm text-slate-600">
                            <span className="font-medium text-slate-900">{i.author}</span> ·{' '}
                            <Time value={i.at} relative />
                          </p>
                          {canRedact && !i.body.startsWith('[Redacted') && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Remove this message from ${i.author}`}
                              onClick={() =>
                                setRedaction({ target: 'message', id: i.id, label: 'this message' })
                              }
                            >
                              <Trash2 aria-hidden />
                            </Button>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words">{i.body}</p>
                        <div className="mt-2">
                          <Files files={i.attachments} />
                        </div>
                      </li>
                    ) : (
                      <li key={i.id} className="flex gap-2 px-3 text-sm text-slate-600">
                        <span aria-hidden>○</span>
                        <span>
                          {eventText(i)} · {i.actor} · <Time value={i.at} relative />
                          {typeof i.data['note'] === 'string' && (
                            <span className="block text-slate-700">“{i.data['note']}”</span>
                          )}
                        </span>
                      </li>
                    ),
                  )}
                </ol>
              )}
            </DataView>
            {open && <Composer ticket={t} onSent={refresh} />}
          </section>
        </div>

        <aside
          aria-label="Details"
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 lg:self-start"
        >
          <dl className="space-y-3">
            <Row label="Requester">
              {t.requester.name}
              <span className="block text-sm text-slate-600">{t.requester.office}</span>
            </Row>
            <Row label="System">{t.system?.name ?? 'Not sure'}</Row>
            <Row label="Category">{t.category.name}</Row>
            <Row label="Priority">
              {open &&
              (isAssignee || isLead || can(me, 'ticket.triage')) &&
              can(me, 'ticket.set-priority') ? (
                <NativeSelect
                  aria-label="Priority"
                  value={t.priority ?? ''}
                  onChange={(e) =>
                    void quick(
                      'actions/set-priority',
                      { priority: e.target.value as Priority },
                      'Priority updated.',
                    )
                  }
                >
                  {!t.priority && <option value="">Not set</option>}
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_META[p].label}
                    </option>
                  ))}
                </NativeSelect>
              ) : (
                <PriorityBadge priority={t.priority} />
              )}
              {t.requesterUrgency && (
                <span className="block text-sm text-slate-600">
                  Requester asked: {PRIORITY_META[t.requesterUrgency].label}
                </span>
              )}
            </Row>
            <Row label="Team">{t.team?.name ?? 'Triage'}</Row>
            <Row label="Assignee">{t.assignee?.name ?? 'Nobody yet'}</Row>
            {t.duplicateOf && (
              <Row label="Duplicate of">
                <Link
                  to={`/tickets/${t.duplicateOf}`}
                  className="font-mono text-navy-700 underline"
                >
                  {t.duplicateOf}
                </Link>
              </Row>
            )}
          </dl>
        </aside>
      </div>

      {Dialog && (
        <Dialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          targets={[target]}
          onDone={(r?: BulkResult[]) => {
            void r;
            setDialog(null);
            setNotice({ tone: 'ok', text: 'Ticket updated.' });
            void refresh();
          }}
        />
      )}
      {redaction && (
        <RedactDialog
          open
          what={redaction}
          onOpenChange={(o) => !o && setRedaction(null)}
          targets={[target]}
          onDone={() => {
            setRedaction(null);
            setNotice({ tone: 'ok', text: 'Content removed.' });
            void refresh();
          }}
        />
      )}
    </div>
  );
}

/** W3 composer: starts in Internal note (PO decision 2); "Wait for the requester's reply" on replies. */
function Composer({ ticket, onSent }: { ticket: StaffTicket; onSent: () => Promise<unknown> }) {
  const { data: me } = useSession();
  const canNote = can(me, 'ticket.message.internal');
  const [kind, setKind] = useState<'INTERNAL_NOTE' | 'PUBLIC_REPLY'>(
    canNote ? 'INTERNAL_NOTE' : 'PUBLIC_REPLY',
  );
  const [body, setBody] = useState('');
  const [wait, setWait] = useState(false);
  const [files, setFiles] = useState<{ ids: string[]; busy: boolean }>({ ids: [], busy: false });
  const [round, setRound] = useState(0);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const canWait =
    kind === 'PUBLIC_REPLY' && ticket.status === 'IN_PROGRESS' && ticket.assignee?.id === me?.id;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return setError('Write a message first.');
    if (files.busy) return setError('Wait for your files to finish uploading.');
    setBusy(true);
    setError(undefined);
    const r =
      wait && canWait
        ? await postAction(`/tickets/${ticket.referenceNumber}/actions/await-requester`, {
            expectedVersion: ticket.version,
            message: body.trim(),
          })
        : await postAction(`/tickets/${ticket.referenceNumber}/messages`, {
            kind,
            body: body.trim(),
            attachmentIds: files.ids,
          });
    setBusy(false);
    if (!r.ok) {
      setError(
        'changed' in r
          ? 'This ticket changed while you were writing. Your text is kept; try again.'
          : (r.message ?? Object.values(r.fields)[0]),
      );
      await onSent();
      return;
    }
    setBody('');
    setWait(false);
    setFiles({ ids: [], busy: false });
    setRound((n) => n + 1);
    await onSent();
  };

  const note = kind === 'INTERNAL_NOTE';
  return (
    <form
      noValidate
      onSubmit={send}
      aria-label="Write a message"
      className={cn(
        'space-y-3 rounded-lg border p-3',
        note ? 'border-warning-200 bg-warning-50' : 'border-slate-200 bg-white',
      )}
    >
      <div
        role="radiogroup"
        aria-label="Message type"
        className="inline-flex rounded-md border border-slate-300 bg-white p-0.5"
      >
        {(['PUBLIC_REPLY', 'INTERNAL_NOTE'] as const)
          .filter((k) => k === 'PUBLIC_REPLY' || canNote)
          .map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                'rounded px-3 py-1 text-sm',
                kind === k ? 'bg-navy-700 text-white' : 'text-slate-700 hover:bg-slate-100',
              )}
            >
              {k === 'PUBLIC_REPLY' ? 'Reply to requester' : '🔒 Internal note'}
            </button>
          ))}
      </div>
      <label htmlFor="composer-body" className="sr-only">
        {note ? 'Internal note' : 'Reply to requester'}
      </label>
      <Textarea
        id="composer-body"
        rows={4}
        maxLength={5000}
        value={body}
        placeholder={note ? 'Only support staff can see this.' : 'The requester sees this reply.'}
        onChange={(e) => setBody(e.target.value)}
        aria-describedby={error ? 'composer-error' : undefined}
      />
      {!(wait && canWait) && (
        <FileUpload key={round} onChange={(ids, uploading) => setFiles({ ids, busy: uploading })} />
      )}
      {error && (
        <p id="composer-error" role="alert" className="text-danger-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {canWait ? (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={wait}
              onChange={(e) => setWait(e.target.checked)}
              className="size-4 accent-navy-700"
            />
            Wait for the requester's reply
          </label>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Sending…' : note ? 'Add note' : 'Send reply'}
        </Button>
      </div>
    </form>
  );
}
