import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  PRIORITIES,
  PRIORITY_META,
  TICKET_STATUS_META,
  TICKET_STATUSES,
  type BulkResult,
  type Page,
  type TicketSummaryStaff,
} from '@isupport/shared';
import { Inbox, Plus } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DataView } from '@/components/common/DataView';
import { EmptyState } from '@/components/common/EmptyState';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Time } from '@/components/common/Time';
import { cn } from '@/lib/utils';
import { http } from '@/service/http';
import { useCategories, useSystems } from '../api';
import type { ActionTarget } from '../triage/actions';
import { BulkBar, BulkResults, RowActions } from '../triage/TriageControls';
import { useTriageDialogs } from '../triage/useTriageDialogs';

type Preset = 'queue_me' | 'queue_team' | 'triage' | 'all';

interface Props {
  title: string;
  /** Tabs for the Work queue; otherwise a single fixed preset. */
  presets: { preset: Preset; label: string }[];
  empty: string;
  /** Triage: row checkboxes, row actions and the bulk bar (W14b). */
  triage?: boolean;
}

const PAGE_SIZE = 25;
const FILTERS = ['q', 'status', 'priority', 'systemId'] as const;
// Filters that arrive from dashboard links (W17–W18) and have no control of their own here.
const LINKED = ['assignee', 'categoryId', 'officeId', 'from', 'to', 'sort'] as const;
const ALL_FILTERS = [...FILTERS, ...LINKED];

/** S07 / W5: the staff ticket list shared by Work queue, Triage and All tickets (FR-020, IA §4.3). */
export function TicketList({ title, presets, empty, triage = false }: Props) {
  const [params, setParams] = useSearchParams();
  const preset = (params.get('view') as Preset | null) ?? presets[0]!.preset;
  const page = Number(params.get('page') ?? 1);
  const filters = Object.fromEntries(ALL_FILTERS.map((f) => [f, params.get(f) ?? ''])) as Record<
    (typeof ALL_FILTERS)[number],
    string
  >;
  const [search, setSearch] = useState(filters.q);
  const systems = useSystems();
  const categories = useCategories();

  const query = useQuery({
    queryKey: ['tickets', 'list', preset, filters, page],
    queryFn: async () =>
      (
        await http.get<Page<TicketSummaryStaff>>('/tickets', {
          params: {
            preset,
            page,
            pageSize: PAGE_SIZE,
            ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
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
  const filtered = ALL_FILTERS.some((f) => filters[f]);
  const listParams = () => ({
    preset,
    ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
  });

  // Triage selection, kept across pages so a filter's tickets can be gathered.
  const [selected, setSelected] = useState<Map<string, ActionTarget>>(new Map());
  const [results, setResults] = useState<BulkResult[] | null>(null);
  const dialogs = useTriageDialogs((r) => {
    setResults(r);
    setSelected(new Map());
  });
  const target = (t: TicketSummaryStaff): ActionTarget => ({
    referenceNumber: t.referenceNumber,
    subject: t.subject,
    version: t.version,
    requesterUrgency: t.requesterUrgency,
    priority: t.priority,
  });
  const toggle = (t: TicketSummaryStaff, on: boolean) =>
    setSelected((m) => {
      const n = new Map(m);
      if (on) n.set(t.referenceNumber, target(t));
      else n.delete(t.referenceNumber);
      return n;
    });
  const selectAll = async () => {
    const { data } = await http.get<Page<TicketSummaryStaff>>('/tickets', {
      params: { ...listParams(), pageSize: 100 },
    });
    setSelected(new Map(data.items.map((t) => [t.referenceNumber, target(t)])));
  };
  const reselect = (refs: string[]) => {
    const rows = query.data?.items.filter((t) => refs.includes(t.referenceNumber)) ?? [];
    setSelected(new Map(rows.map((t) => [t.referenceNumber, target(t)])));
    setResults(null);
  };

  return (
    <>
      <PageHeader
        title={title}
        actions={
          <Link to="/tickets/new" className={buttonVariants({ variant: 'secondary' })}>
            <Plus aria-hidden /> New ticket
          </Link>
        }
      />
      {presets.length > 1 && (
        <nav aria-label="Queues" className="mb-4 flex gap-1 border-b border-slate-200">
          {presets.map((p) => (
            <button
              key={p.preset}
              type="button"
              aria-current={p.preset === preset ? 'page' : undefined}
              onClick={() => go({ view: p.preset })}
              className={cn(
                '-mb-px border-b-2 px-3 py-2',
                p.preset === preset
                  ? 'border-navy-700 font-semibold text-navy-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900',
              )}
            >
              {p.label}
            </button>
          ))}
        </nav>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form
          role="search"
          className="flex min-w-0 flex-1 gap-2 sm:max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            go({ q: search.trim() });
          }}
        >
          <Input
            type="search"
            aria-label="Search reference or words"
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
          className="w-auto"
          value={filters.status}
          onChange={(e) => go({ status: e.target.value })}
        >
          <option value="">Any status</option>
          {filters.status.includes(',') && (
            <option value={filters.status}>
              {filters.status
                .split(',')
                .map((s) => TICKET_STATUS_META[s as keyof typeof TICKET_STATUS_META]?.label ?? s)
                .join(' or ')}
            </option>
          )}
          {TICKET_STATUSES.map((s) => (
            <option key={s} value={s}>
              {TICKET_STATUS_META[s].label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Priority"
          className="w-auto"
          value={filters.priority}
          onChange={(e) => go({ priority: e.target.value })}
        >
          <option value="">Any priority</option>
          {filters.priority.includes(',') && (
            <option value={filters.priority}>
              {filters.priority
                .split(',')
                .map((p) => PRIORITY_META[p as keyof typeof PRIORITY_META]?.label ?? p)
                .join(' or ')}
            </option>
          )}
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_META[p].label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="System"
          className="w-auto"
          value={filters.systemId}
          onChange={(e) => go({ systemId: e.target.value })}
        >
          <option value="">Any system</option>
          {systems.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
        {filtered && (
          <Button
            variant="link"
            onClick={() => {
              setSearch('');
              go(Object.fromEntries(ALL_FILTERS.map((f) => [f, ''])));
            }}
          >
            Clear all
          </Button>
        )}
      </div>

      {LINKED.some((f) => filters[f]) && (
        <p className="mb-4 text-sm text-slate-700">
          <span className="font-medium">Also filtered:</span>{' '}
          {[
            filters.assignee === 'none' && 'unassigned',
            filters.assignee &&
              filters.assignee !== 'none' &&
              `assigned to ${query.data?.items[0]?.assignee?.name ?? 'one person'}`,
            filters.categoryId &&
              `category ${categories.data?.find((c) => String(c.id) === filters.categoryId)?.name ?? ''}`,
            filters.officeId && 'one office and the offices under it',
            (filters.from || filters.to) &&
              `submitted ${filters.from || '…'} to ${filters.to || '…'}`,
            filters.sort === 'submittedAt' && 'oldest first',
            filters.sort === '-priority' && 'highest priority first',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {triage && results && (
        <BulkResults results={results} onReselect={reselect} onDismiss={() => setResults(null)} />
      )}
      {triage && (
        <BulkBar
          selected={[...selected.values()]}
          total={query.data?.total ?? 0}
          onSelectAll={() => void selectAll()}
          onClear={() => setSelected(new Map())}
          onOpen={dialogs.openDialog}
        />
      )}
      {dialogs.element}
      {dialogs.done && (
        <p role="status" className="sr-only">
          {dialogs.done}
        </p>
      )}
      <DataView
        label="tickets"
        isLoading={query.isLoading}
        error={query.error}
        data={query.data}
        onRetry={() => void query.refetch()}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyState icon={Inbox} title={filtered ? 'No tickets match these filters.' : empty} />
        }
      >
        {(d) => (
          <>
            {/* Desktop table (W5) */}
            <div className="hidden overflow-x-auto rounded-lg border border-slate-200 bg-white md:block">
              <table className="w-full text-left">
                <caption className="sr-only">
                  {title}, page {d.page}
                </caption>
                <thead className="border-b border-slate-200 bg-slate-50 text-sm text-slate-700">
                  <tr>
                    {triage && (
                      <th scope="col" className="w-10 p-3">
                        <input
                          type="checkbox"
                          aria-label="Select all on this page"
                          className="size-4 accent-navy-700"
                          checked={
                            d.items.length > 0 &&
                            d.items.every((t) => selected.has(t.referenceNumber))
                          }
                          onChange={(e) => d.items.forEach((t) => toggle(t, e.target.checked))}
                        />
                      </th>
                    )}
                    <th scope="col" className="p-3">
                      Reference
                    </th>
                    <th scope="col" className="p-3">
                      Subject
                    </th>
                    <th scope="col" className="p-3">
                      System
                    </th>
                    <th scope="col" className="p-3">
                      Priority
                    </th>
                    <th scope="col" className="p-3">
                      Status
                    </th>
                    <th scope="col" className="p-3">
                      Team · Assignee
                    </th>
                    <th scope="col" className="p-3">
                      Updated
                    </th>
                    {triage && (
                      <th scope="col" className="p-3">
                        <span className="sr-only">Actions</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((t) => (
                    <tr
                      key={t.referenceNumber}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                    >
                      {triage && (
                        <td className="p-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${t.referenceNumber}`}
                            className="size-4 accent-navy-700"
                            checked={selected.has(t.referenceNumber)}
                            onChange={(e) => toggle(t, e.target.checked)}
                          />
                        </td>
                      )}
                      <td className="p-3 font-mono text-sm whitespace-nowrap">
                        {t.referenceNumber}
                      </td>
                      <td className="max-w-80 p-3">
                        <Link
                          to={`/tickets/${t.referenceNumber}`}
                          className="line-clamp-2 font-medium text-navy-700 hover:underline"
                        >
                          {t.subject}
                        </Link>
                        <span className="text-sm text-slate-600">
                          {t.requester.name} · {t.office.name}
                        </span>
                        {t.needsReassignment && (
                          <span className="ml-2 text-sm font-medium text-warning-700">
                            Needs reassignment
                          </span>
                        )}
                      </td>
                      <td className="p-3">{t.system?.name ?? 'Not sure'}</td>
                      <td className="p-3">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="p-3">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="p-3 text-sm">
                        {t.team?.name ?? <span className="text-slate-600">Triage</span>}
                        {t.assignee && (
                          <span className="block text-slate-600">{t.assignee.name}</span>
                        )}
                      </td>
                      <td className="p-3 text-sm whitespace-nowrap">
                        <Time value={t.updatedAt} relative />
                      </td>
                      {triage && (
                        <td className="p-3">
                          <RowActions target={target(t)} onOpen={dialogs.openDialog} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile cards (W5) */}
            <ul aria-label={title} className="space-y-2 md:hidden">
              {d.items.map((t) => (
                <li
                  key={t.referenceNumber}
                  className="relative rounded-lg border border-slate-200 bg-white p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-sm text-slate-600">
                    {triage && (
                      <input
                        type="checkbox"
                        aria-label={`Select ${t.referenceNumber}`}
                        className="relative z-10 size-5 accent-navy-700"
                        checked={selected.has(t.referenceNumber)}
                        onChange={(e) => toggle(t, e.target.checked)}
                      />
                    )}
                    <span className="mr-auto font-mono">{t.referenceNumber}</span>
                    <Time value={t.updatedAt} relative />
                    {triage && <RowActions target={target(t)} onOpen={dialogs.openDialog} />}
                  </div>
                  <Link
                    to={`/tickets/${t.referenceNumber}`}
                    className="mt-1 block font-medium text-navy-700 after:absolute after:inset-0"
                  >
                    {t.subject}
                  </Link>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge status={t.status} />
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {t.system?.name ?? 'Not sure'} · {t.team?.name ?? 'Triage'}
                  </p>
                </li>
              ))}
            </ul>
            <nav aria-label="Pagination" className="mt-4 flex items-center justify-between">
              <p className="text-slate-600">
                Showing {(d.page - 1) * d.pageSize + 1}–{Math.min(d.page * d.pageSize, d.total)} of{' '}
                {d.total}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={d.page <= 1}
                  onClick={() => go({ ...filters, view: preset, page: String(d.page - 1) })}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={d.page * d.pageSize >= d.total}
                  onClick={() => go({ ...filters, view: preset, page: String(d.page + 1) })}
                >
                  Next
                </Button>
              </div>
            </nav>
          </>
        )}
      </DataView>
    </>
  );
}
