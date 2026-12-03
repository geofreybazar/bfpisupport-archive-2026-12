import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MANILA_OFFSET_MS, type NotificationType, type Page } from '@isupport/shared';
import { http } from '@/service/http';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  reference: string | null;
  readAt: string | null;
  createdAt: string;
}

export const NOTIFICATIONS_KEY = ['notifications'] as const;

/** Polled every 60 s while the tab is visible (W15a, FR-044). */
export const useUnreadCount = () =>
  useQuery({
    queryKey: [...NOTIFICATIONS_KEY, 'unread-count'],
    queryFn: async () =>
      (await http.get<{ count: number }>('/notifications/unread-count')).data.count,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

export const useNotifications = (opts: {
  page?: number;
  pageSize?: number;
  unread?: boolean;
  enabled?: boolean;
}) =>
  useQuery({
    queryKey: [...NOTIFICATIONS_KEY, 'list', opts.page ?? 1, opts.pageSize ?? 25, !!opts.unread],
    queryFn: async () =>
      (
        await http.get<Page<NotificationItem>>('/notifications', {
          params: {
            page: opts.page ?? 1,
            pageSize: opts.pageSize ?? 25,
            ...(opts.unread && { unread: true }),
          },
        })
      ).data,
    enabled: opts.enabled ?? true,
  });

export function useMarkRead() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
  return {
    one: async (id: string) => {
      await http.post(`/notifications/${id}/read`);
      await refresh();
    },
    all: async () => {
      await http.post('/notifications/read-all');
      await refresh();
    },
  };
}

const dayKey = (d: Date) => new Date(d.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);

/** "Today", "Yesterday" or a Manila date, for grouping the centre by day (W15b). */
export function dayLabel(iso: string, now = new Date()): string {
  const key = dayKey(new Date(iso));
  if (key === dayKey(now)) return 'Today';
  if (key === dayKey(new Date(now.getTime() - 86_400_000))) return 'Yesterday';
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export const badgeText = (count: number) => (count > 9 ? '9+' : String(count));
