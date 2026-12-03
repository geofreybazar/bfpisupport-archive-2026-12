import { useNavigate, useSearchParams } from 'react-router';
import { BellOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataView } from '@/components/common/DataView';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Time } from '@/components/common/Time';
import { cn } from '@/lib/utils';
import {
  dayLabel,
  useMarkRead,
  useNotifications,
  useUnreadCount,
  type NotificationItem,
} from './api';

/** W15b notification centre (S08): All / Unread, grouped by Manila day, paginated. */
export function NotificationsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const unread = params.get('view') === 'unread';
  const page = Number(params.get('page') ?? 1);
  const list = useNotifications({ page, unread });
  const count = useUnreadCount().data ?? 0;
  const mark = useMarkRead();

  const open = async (n: NotificationItem) => {
    if (!n.readAt) await mark.one(n.id);
    if (n.reference) void navigate(`/tickets/${n.reference}`);
  };
  const go = (next: Record<string, string>) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      for (const [k, v] of Object.entries(next)) {
        if (v) n.set(k, v);
        else n.delete(k);
      }
      return n;
    });

  return (
    <>
      <PageHeader
        title="Notifications"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Notifications' }]}
        actions={
          count > 0 && (
            <Button variant="secondary" onClick={() => void mark.all()}>
              Mark all read
            </Button>
          )
        }
      />
      <nav aria-label="Show" className="mb-4 flex gap-1 border-b border-slate-200">
        {[
          ['', 'All'],
          ['unread', `Unread (${count})`],
        ].map(([view, label]) => (
          <button
            key={view}
            type="button"
            aria-current={(params.get('view') ?? '') === view ? 'page' : undefined}
            onClick={() => go({ view: view!, page: '' })}
            className={cn(
              '-mb-px border-b-2 px-3 py-2',
              (params.get('view') ?? '') === view
                ? 'border-navy-700 font-semibold text-navy-700'
                : 'border-transparent text-slate-600',
            )}
          >
            {label}
          </button>
        ))}
      </nav>
      <DataView
        label="your notifications"
        isLoading={list.isLoading}
        error={list.error}
        data={list.data}
        onRetry={() => void list.refetch()}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyState
            icon={BellOff}
            title={unread ? 'No unread notifications.' : "You're all caught up."}
          />
        }
      >
        {(d) => {
          const groups = new Map<string, NotificationItem[]>();
          for (const n of d.items)
            groups.set(dayLabel(n.createdAt), [...(groups.get(dayLabel(n.createdAt)) ?? []), n]);
          return (
            <>
              {[...groups].map(([day, items]) => (
                <section key={day} aria-labelledby={`day-${day}`} className="mb-4">
                  <h2
                    id={`day-${day}`}
                    className="mb-1 text-sm font-semibold tracking-wide text-slate-600 uppercase"
                  >
                    {day}
                  </h2>
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                    {items.map((n) => (
                      <li key={n.id}>
                        <button
                          type="button"
                          onClick={() => void open(n)}
                          className={cn(
                            'flex w-full items-start gap-3 p-3 text-left hover:bg-slate-50',
                            !n.readAt && 'font-semibold',
                          )}
                        >
                          <span
                            aria-label={n.readAt ? undefined : 'Unread'}
                            className={cn(
                              'mt-2 size-2 shrink-0 rounded-full',
                              !n.readAt && 'bg-navy-700',
                            )}
                          />
                          <span className="w-20 shrink-0 text-sm font-normal text-slate-600">
                            <Time value={n.createdAt} relative />
                          </span>
                          <span className="flex-1">{n.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {d.total > d.pageSize && (
                <nav aria-label="Pagination" className="flex items-center justify-between">
                  <p className="text-slate-600">
                    Showing {(d.page - 1) * d.pageSize + 1}–{Math.min(d.page * d.pageSize, d.total)}{' '}
                    of {d.total}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={d.page <= 1}
                      onClick={() => go({ page: String(d.page - 1) })}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={d.page * d.pageSize >= d.total}
                      onClick={() => go({ page: String(d.page + 1) })}
                    >
                      Next
                    </Button>
                  </div>
                </nav>
              )}
            </>
          );
        }}
      </DataView>
    </>
  );
}
