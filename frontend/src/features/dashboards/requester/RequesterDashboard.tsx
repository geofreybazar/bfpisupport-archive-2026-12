import { Link } from 'react-router';
import type { RequesterDashboard as Data, TicketSummaryRequester } from '@isupport/shared';
import { MessageCircleQuestion } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { DataView } from '@/components/common/DataView';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Time } from '@/components/common/Time';
import { Skeleton } from '@/components/ui/skeleton';
import { useTicket } from '@/features/tickets/api';
import { ResolvedBanner } from '@/features/tickets/detail/requester/ResolvedBanner';
import { figureLink, useDashboard } from '../api';
import { FigureTile } from '../parts';

/** IA §3.1 and the approved RequesterDashboard prototype (FR-050, US8 scenario 1). */
export function RequesterDashboard() {
  const query = useDashboard<Data>('requester');
  return (
    <DataView
      label="your dashboard"
      isLoading={query.isLoading}
      error={query.error}
      data={query.data}
      onRetry={() => void query.refetch()}
      loading={<Skeleton className="h-48 w-full" />}
    >
      {(d) => <RequesterView d={d} />}
    </DataView>
  );
}

export function RequesterView({ d }: { d: Data }) {
  return (
    <div className="flex flex-col gap-6">
      {d.waiting.count > 0 && (
        <section
          aria-labelledby="wait-h"
          className="overflow-hidden rounded-lg border border-warning-200 bg-white"
        >
          <h2
            id="wait-h"
            className="flex items-center gap-2.5 bg-warning-50 px-5 py-3.5 font-bold text-warning-700"
          >
            <MessageCircleQuestion aria-hidden className="size-5" />
            Waiting for your reply ({d.waiting.count})
          </h2>
          <ul>
            {d.waiting.items.map((t) => (
              <li
                key={t.referenceNumber}
                className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-5 py-3.5"
              >
                <span className="w-36 font-mono text-sm font-semibold text-slate-600">
                  {t.referenceNumber}
                </span>
                <span className="min-w-0 flex-1 basis-60 font-semibold">{t.subject}</span>
                <span className="text-sm text-slate-600">
                  Support asked <Time value={t.updatedAt} relative />
                </span>
                <Link
                  to={`/tickets/${t.referenceNumber}`}
                  aria-label={`Reply to ${t.referenceNumber}`}
                  className={buttonVariants({ size: 'sm' })}
                >
                  Reply
                </Link>
              </li>
            ))}
          </ul>
          {d.waiting.count > d.waiting.items.length && (
            <Link
              to={figureLink(d.waiting, true)}
              className="block border-t border-slate-100 px-5 py-3 text-sm font-medium text-navy-700 hover:underline"
            >
              See all {d.waiting.count} →
            </Link>
          )}
        </section>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <FigureTile label="Open" figure={d.open} requester />
        <FigureTile label="Resolved, please confirm" figure={d.resolved} requester />
        <FigureTile label="Closed this year" figure={d.closedThisYear} requester />
      </div>

      {d.resolved.items.length > 0 && (
        <section aria-labelledby="res-h" className="space-y-3">
          <h2 id="res-h" className="font-bold">
            Resolved: is it working now?
          </h2>
          {d.resolved.items.map((t) => (
            <ResolvedItem key={t.referenceNumber} t={t} />
          ))}
        </section>
      )}

      <OpenTickets d={d} />
    </div>
  );
}

/** The T115 confirm and reopen controls, on the dashboard; they need the ticket's detail. */
function ResolvedItem({ t }: { t: TicketSummaryRequester }) {
  const detail = useTicket(t.referenceNumber);
  return (
    <div className="space-y-2">
      <p>
        <Link
          to={`/tickets/${t.referenceNumber}`}
          className="font-mono font-semibold text-navy-700"
        >
          {t.referenceNumber}
        </Link>{' '}
        · {t.subject}
      </p>
      {detail.data ? <ResolvedBanner t={detail.data} /> : <Skeleton className="h-28 w-full" />}
    </div>
  );
}

function OpenTickets({ d }: { d: Data }) {
  return (
    <section aria-labelledby="open-h" className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <h2 id="open-h" className="font-bold">
          My open tickets
        </h2>
        <Link
          to={figureLink(d.open, true)}
          className="text-sm font-medium text-navy-700 hover:underline"
        >
          View all
        </Link>
      </div>
      {d.open.items.length === 0 ? (
        <p className="px-5 py-6 text-slate-600">
          No open tickets.{' '}
          <Link to="/tickets/new" className="text-navy-700 underline">
            Report a concern
          </Link>{' '}
          when something isn't working.
        </p>
      ) : (
        <ul>
          {d.open.items.map((t) => (
            <li
              key={t.referenceNumber}
              className="relative flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 px-5 py-3 last:border-0 hover:bg-slate-50"
            >
              <span className="w-36 font-mono text-sm text-slate-600">{t.referenceNumber}</span>
              <Link
                to={`/tickets/${t.referenceNumber}`}
                className="min-w-0 flex-1 basis-56 font-medium text-navy-700 after:absolute after:inset-0 hover:underline"
              >
                {t.subject}
              </Link>
              <StatusBadge status={t.status} audience="requester" />
              <span className="text-sm text-slate-600">
                <Time value={t.updatedAt} relative />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
