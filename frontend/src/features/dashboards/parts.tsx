import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Figure, TicketSummaryStaff } from '@isupport/shared';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Time } from '@/components/common/Time';
import { cn } from '@/lib/utils';
import { figureLink } from './api';

/** A headline number that links to its list (W17). */
export function FigureTile({
  label,
  figure,
  requester = false,
}: {
  label: string;
  figure: Figure;
  requester?: boolean;
}) {
  return (
    <Link
      to={figureLink(figure, requester)}
      data-testid="dashboard-figure"
      className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-white px-5 py-4 text-slate-900 hover:border-navy-600 hover:bg-navy-50"
    >
      <span className="text-sm font-semibold text-slate-600">{label}</span>
      <span className="text-3xl font-bold tabular-nums">{figure.count.toLocaleString()}</span>
    </Link>
  );
}

/** A headline value that is not a count (a duration), still linking to the tickets behind it. */
export function ValueTile({
  label,
  value,
  to,
  hint,
}: {
  label: string;
  value: string;
  to: string;
  hint?: string;
}) {
  return (
    <Link
      to={to}
      title={hint}
      className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-white px-5 py-4 text-slate-900 hover:border-navy-600 hover:bg-navy-50"
    >
      <span className="text-sm font-semibold text-slate-600">{label}</span>
      <span className="text-3xl font-bold tabular-nums">{value}</span>
      {hint && <span className="text-xs text-slate-600">{hint}</span>}
    </Link>
  );
}

export function Tiles({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}

type Mode = 'chart' | 'table';

/** Chart by default; table by default on phones (W18). The choice is remembered per chart. */
function useMode(id: string): [Mode, (m: Mode) => void] {
  const key = `dashboard.view.${id}`;
  const [mode, setMode] = useState<Mode>(() => {
    const saved = localStorage.getItem(key);
    if (saved === 'chart' || saved === 'table') return saved;
    return window.matchMedia?.('(max-width: 599px)').matches ? 'table' : 'chart';
  });
  return [
    mode,
    (m) => {
      localStorage.setItem(key, m);
      setMode(m);
    },
  ];
}

/** A titled chart with its "View as table" alternative (FR-080, W18). */
export function ChartCard({
  id,
  title,
  chart,
  table,
  action,
}: {
  id: string;
  title: string;
  chart: ReactNode;
  table: ReactNode;
  action?: ReactNode;
}) {
  const [mode, setMode] = useMode(id);
  return (
    <section
      aria-labelledby={`${id}-h`}
      className="min-w-0 rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-h`} className="font-semibold">
          {title}
        </h2>
        <div className="flex items-center gap-3">
          {action}
          <div
            role="group"
            aria-label={`${title}: show as`}
            className="flex rounded-md border border-slate-300 text-sm"
          >
            {(['chart', 'table'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={cn(
                  'px-2.5 py-1 first:rounded-l-md last:rounded-r-md',
                  mode === m ? 'bg-navy-700 text-white' : 'text-slate-700 hover:bg-slate-50',
                )}
              >
                {m === 'chart' ? 'Chart' : 'Table'}
              </button>
            ))}
          </div>
        </div>
      </div>
      {mode === 'chart' ? chart : table}
    </section>
  );
}

export interface BarRow {
  label: string;
  figure: Figure;
}

/**
 * Horizontal bars as links: each row is one keyboard stop that opens the matching list, and the
 * number is always printed, so the bar is never the only way to read it.
 */
export function BarList({ rows, unit = 'tickets' }: { rows: BarRow[]; unit?: string }) {
  if (!rows.length) return <p className="text-slate-600">No tickets.</p>;
  const max = Math.max(...rows.map((r) => r.figure.count), 1);
  return (
    <ul className="space-y-1">
      {rows.map((r) => (
        <li key={r.label}>
          <Link
            to={figureLink(r.figure)}
            aria-label={`${r.label}, ${r.figure.count} ${unit}, open the list`}
            className="grid grid-cols-[minmax(6rem,10rem)_1fr_3rem] items-center gap-3 rounded px-1 py-1 hover:bg-navy-50"
          >
            <span className="truncate text-sm text-slate-700">{r.label}</span>
            <span
              className="h-3 rounded-r bg-navy-700"
              style={{ width: `${(r.figure.count / max) * 100}%` }}
            />
            <span className="text-right text-sm font-semibold tabular-nums">{r.figure.count}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The table alternative for a BarList. */
export function BarTable({
  rows,
  label,
  caption,
}: {
  rows: BarRow[];
  label: string;
  caption: string;
}) {
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="border-b border-slate-200 text-slate-700">
        <tr>
          <th scope="col" className="py-2">
            {label}
          </th>
          <th scope="col" className="py-2 text-right">
            Tickets
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="border-b border-slate-100 last:border-0">
            <th scope="row" className="py-2 font-normal">
              {r.label}
            </th>
            <td className="py-2 text-right tabular-nums">
              <Link to={figureLink(r.figure)} className="font-semibold text-navy-700 underline">
                {r.figure.count}
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A short list of tickets on a dashboard, with a link to the full list. */
export function TicketRows({
  title,
  items,
  more,
  empty,
}: {
  title: string;
  items: TicketSummaryStaff[];
  more: { to: string; label: string };
  empty: string;
}) {
  const id = title.replace(/\W+/g, '-').toLowerCase();
  return (
    <section aria-labelledby={id} className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        <Link to={more.to} className="text-sm font-medium text-navy-700 hover:underline">
          {more.label} →
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-6 text-slate-600">{empty}</p>
      ) : (
        <ul>
          {items.map((t) => (
            <li
              key={t.referenceNumber}
              className="relative flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50"
            >
              <span className="w-36 font-mono text-sm text-slate-600">{t.referenceNumber}</span>
              <Link
                to={`/tickets/${t.referenceNumber}`}
                className="min-w-0 flex-1 basis-56 font-medium text-navy-700 after:absolute after:inset-0 hover:underline"
              >
                {t.subject}
              </Link>
              <span className="text-sm text-slate-600">{t.system?.name ?? 'Not sure'}</span>
              <PriorityBadge priority={t.priority} />
              <StatusBadge status={t.status} />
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
