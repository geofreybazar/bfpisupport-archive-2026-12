import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  TICKET_STATUS_META,
  TICKET_STATUSES,
  type Page,
  type TicketStatus,
  type TicketSummaryRequester,
} from '@isupport/shared';
import { Plus, Ticket } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DataView } from '@/components/common/DataView';
import { EmptyState } from '@/components/common/EmptyState';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Time } from '@/components/common/Time';
import { http } from '@/service/http';

const PAGE_SIZE = 25;

/** S04 My tickets: own tickets only, status filter and search, newest first (FR-007). */
export function MyTicketsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = (params.get('status') ?? '') as TicketStatus | '';
  // From the requester dashboard (T136): several statuses, or "closed this year".
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Number(params.get('page') ?? 1);
  const [search, setSearch] = useState(q);

  const query = useQuery({
    queryKey: ['tickets', 'mine', q, status, from, to, page],
    queryFn: async () =>
      (
        await http.get<Page<TicketSummaryRequester>>('/tickets/mine', {
          params: {
            q: q || undefined,
            status: status || undefined,
            from: from || undefined,
            to: to || undefined,
            page,
            pageSize: PAGE_SIZE,
          },
        })
      ).data,
    placeholderData: keepPreviousData,
  });

  const go = (next: Record<string, string>) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      for (const [k, v] of Object.entries({ page: '1', ...next })) {
        if (v) n.set(k, v);
        else n.delete(k);
      }
      return n;
    });
  const filtered = !!(q || status || from || to);

  return (
    <>
      <PageHeader
        title="My tickets"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'My tickets' }]}
        actions={
          <Link to="/tickets/new" className={buttonVariants()}>
            <Plus aria-hidden /> New ticket
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <form
          role="search"
          className="flex min-w-0 flex-1 gap-2 sm:max-w-md"
          onSubmit={(e) => {
            e.preventDefault();
            go({ q: search.trim() });
          }}
        >
          <Input
            type="search"
            aria-label="Search by reference or words"
            placeholder="Reference or words"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <NativeSelect
          aria-label="Status"
          value={status}
          onChange={(e) => go({ status: e.target.value })}
          className="w-auto"
        >
          <option value="">All statuses</option>
          {status.includes(',') && (
            <option value={status}>
              {status
                .split(',')
                .map((s) => TICKET_STATUS_META[s as TicketStatus]?.requesterLabel ?? s)
                .join(' or ')}
            </option>
          )}
          {TICKET_STATUSES.map((s) => (
            <option key={s} value={s}>
              {TICKET_STATUS_META[s].requesterLabel}
            </option>
          ))}
        </NativeSelect>
        {(from || to) && (
          <p className="flex items-center gap-1 text-sm text-slate-700">
            Submitted {from || '…'} to {to || '…'}
            <Button variant="link" size="sm" onClick={() => go({ from: '', to: '' })}>
              Clear dates
            </Button>
          </p>
        )}
      </div>
      <DataView
        label="your tickets"
        isLoading={query.isLoading}
        error={query.error}
        data={query.data}
        onRetry={() => void query.refetch()}
        isEmpty={(d) => d.items.length === 0}
        loading={[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-20 animate-pulse rounded-lg border border-slate-200 bg-slate-100"
          />
        ))}
        empty={
          filtered ? (
            <EmptyState icon={Ticket} title="No tickets match your search." />
          ) : (
            <EmptyState
              icon={Ticket}
              title="No tickets yet. When you report a concern, it'll appear here."
              action={
                <Link to="/tickets/new" className={buttonVariants()}>
                  <Plus aria-hidden /> New ticket
                </Link>
              }
            />
          )
        }
      >
        {(d) => (
          <>
            <ul aria-label="My tickets" className="space-y-2">
              {d.items.map((t) => (
                <li
                  key={t.referenceNumber}
                  className="relative rounded-lg border border-slate-200 bg-white p-4 hover:bg-slate-50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm text-slate-600">{t.referenceNumber}</span>
                    <StatusBadge status={t.status} audience="requester" />
                  </div>
                  {/* The whole card is clickable through the stretched link (one tab stop). */}
                  <Link
                    to={`/tickets/${t.referenceNumber}`}
                    className="mt-1 block font-medium text-navy-700 after:absolute after:inset-0 hover:underline"
                  >
                    {t.subject}
                  </Link>
                  <p className="mt-1 text-sm text-slate-600">
                    {t.category.name}
                    {t.system && ` · ${t.system.name}`} · Updated{' '}
                    <Time value={t.updatedAt} relative />
                  </p>
                </li>
              ))}
            </ul>
            {d.total > d.pageSize && (
              <nav aria-label="Pagination" className="mt-4 flex items-center justify-between">
                <p className="text-slate-600">
                  {(d.page - 1) * d.pageSize + 1}–{Math.min(d.page * d.pageSize, d.total)} of{' '}
                  {d.total}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={d.page <= 1}
                    onClick={() => go({ q, status, page: String(d.page - 1) })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={d.page * d.pageSize >= d.total}
                    onClick={() => go({ q, status, page: String(d.page + 1) })}
                  >
                    Next
                  </Button>
                </div>
              </nav>
            )}
          </>
        )}
      </DataView>
    </>
  );
}
