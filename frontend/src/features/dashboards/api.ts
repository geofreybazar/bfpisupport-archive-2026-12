import { useQuery } from '@tanstack/react-query';
import type { Figure, ListQuery, Permission } from '@isupport/shared';
import { http } from '@/service/http';

export const DASHBOARDS_KEY = ['dashboards'] as const;

/** One dashboard's figures; `path` is the endpoint under /dashboards. */
export const useDashboard = <T>(
  path: string,
  params: Record<string, string> = {},
  enabled = true,
) =>
  useQuery({
    queryKey: [...DASHBOARDS_KEY, path, params],
    queryFn: async () => (await http.get<T>(`/dashboards/${path}`, { params })).data,
    enabled,
  });

const PRESET_PATHS: Record<string, string> = {
  queue_me: '/queue?view=queue_me',
  queue_team: '/queue?view=queue_team',
  triage: '/triage',
};

/**
 * The list a figure links to, with exactly the filters it was counted with (FR-050, W17). Staff
 * figures go to Work queue, Triage or All tickets by preset; requester figures to My tickets.
 */
export function listLink(listQuery: ListQuery, requester = false): string {
  const { preset, ...filters } = listQuery;
  const base = requester ? '/my-tickets' : (PRESET_PATHS[preset ?? ''] ?? '/tickets');
  const qs = new URLSearchParams(filters).toString();
  if (!qs) return base;
  return `${base}${base.includes('?') ? '&' : '?'}${qs}`;
}

export const figureLink = (f: Figure, requester = false) => listLink(f.listQuery, requester);

export type DashboardView = 'agent' | 'lead' | 'triage' | 'overview' | 'mine';

/** Role tabs, most operational first (W17); "My tickets" is everyone's. */
export const VIEWS: { view: DashboardView; label: string; permission: Permission }[] = [
  { view: 'agent', label: 'My work', permission: 'dashboard.agent' },
  { view: 'lead', label: 'My team', permission: 'dashboard.lead' },
  { view: 'triage', label: 'Triage', permission: 'dashboard.triage' },
  { view: 'overview', label: 'Overview', permission: 'dashboard.management' },
  { view: 'mine', label: 'My tickets', permission: 'ticket.read.own' },
];

/** Minutes as "2h 05m" or "1d 4h"; null as an em dash. */
export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  if (h < 24) return `${h}h ${String(minutes % 60).padStart(2, '0')}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}
