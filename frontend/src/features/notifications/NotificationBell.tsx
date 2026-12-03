import { useNavigate } from 'react-router';
import { Bell } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Time } from '@/components/common/Time';
import { cn } from '@/lib/utils';
import {
  badgeText,
  useMarkRead,
  useNotifications,
  useUnreadCount,
  type NotificationItem,
} from './api';

/** W15a: unread badge, the latest 10, Mark all read, View all. */
export function NotificationBell() {
  const navigate = useNavigate();
  const count = useUnreadCount().data ?? 0;
  const latest = useNotifications({ pageSize: 10 });
  const mark = useMarkRead();

  const open = async (n: NotificationItem) => {
    if (!n.readAt) await mark.one(n.id);
    if (n.reference) void navigate(`/tickets/${n.reference}`);
  };

  return (
    <>
      {/* Announces a change in the count without moving focus. */}
      <span className="sr-only" aria-live="polite">
        {count ? `${count} unread notifications` : ''}
      </span>
      <DropdownMenu>
        <span className="relative inline-flex">
          <DropdownMenuTrigger
            aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
            className="inline-flex size-9 items-center justify-center rounded-md hover:bg-navy-800"
          >
            <Bell aria-hidden className="size-5" />
          </DropdownMenuTrigger>
          {/* Outside the button, so the "9+" badge is not read as part of its label (WCAG 2.5.3). */}
          {count > 0 && (
            <span
              aria-hidden
              className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-5 rounded-full bg-brand-red px-1 text-center text-xs leading-5 font-semibold text-white"
            >
              {badgeText(count)}
            </span>
          )}
        </span>
        <DropdownMenuContent align="end" className="w-80">
          <div className="flex items-center justify-between px-2 py-1.5">
            <span className="font-semibold">Notifications</span>
            {count > 0 && (
              <button
                type="button"
                className="text-sm text-navy-700 hover:underline"
                onClick={() => void mark.all()}
              >
                Mark all read
              </button>
            )}
          </div>
          <DropdownMenuSeparator />
          {latest.data?.items.length ? (
            latest.data.items.map((n) => (
              <DropdownMenuItem
                key={n.id}
                onClick={() => void open(n)}
                className="flex flex-col items-start gap-0.5"
              >
                <span className={cn('flex w-full items-start gap-2', !n.readAt && 'font-semibold')}>
                  {!n.readAt && (
                    <span
                      aria-label="Unread"
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-navy-700"
                    />
                  )}
                  <span className="flex-1">{n.title}</span>
                </span>
                <span className="text-xs text-slate-600">
                  <Time value={n.createdAt} relative />
                </span>
              </DropdownMenuItem>
            ))
          ) : (
            <p className="px-2 py-4 text-center text-slate-600">
              {latest.isLoading ? 'Loading…' : "You're all caught up."}
            </p>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => void navigate('/notifications')}
            className="justify-center text-navy-700"
          >
            View all notifications
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
