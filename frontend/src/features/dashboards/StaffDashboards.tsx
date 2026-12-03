import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  DASHBOARD_PERIODS,
  PRIORITIES,
  PRIORITY_META,
  type AgentDashboard,
  type ManagementDashboard,
  type Priority,
  type TeamLeadDashboard,
  type TriageDashboard,
} from '@isupport/shared';
import { DataView } from '@/components/common/DataView';
import { NativeSelect } from '@/components/common/NativeSelect';
import { Skeleton } from '@/components/ui/skeleton';
import { can, useSession } from '@/features/auth/session';
import { useOffices } from '@/features/admin/api';
import { figureLink, formatMinutes, listLink, useDashboard } from './api';
import { BarList, BarTable, ChartCard, FigureTile, TicketRows, Tiles, ValueTile } from './parts';

function Load<T>({
  path,
  params,
  children,
}: {
  path: string;
  params?: Record<string, string>;
  children: (d: T) => React.ReactNode;
}) {
  const query = useDashboard<T>(path, params);
  return (
    <DataView
      label="this dashboard"
      isLoading={query.isLoading}
      error={query.error}
      data={query.data}
      onRetry={() => void query.refetch()}
      loading={
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      }
    >
      {children}
    </DataView>
  );
}

/** IA §3.2, W17 "My work". */
export function AgentView() {
  return (
    <Load<AgentDashboard> path="agent">
      {(d) => (
        <div className="flex flex-col gap-6">
          <Tiles>
            <FigureTile label="Assigned to me" figure={d.assignedToMe} />
            <FigureTile label="In progress" figure={d.inProgress} />
            <FigureTile label="Waiting on requester" figure={d.waitingOnRequester} />
            <FigureTile label="Resolved, awaiting confirmation" figure={d.resolved} />
          </Tiles>
          <TicketRows
            title="My queue: highest priority first"
            items={d.queue}
            more={{ to: figureLink(d.assignedToMe), label: 'Open my queue' }}
            empty="Nothing assigned to you right now."
          />
        </div>
      )}
    </Load>
  );
}

// An ordinal one-hue ramp, light to dark, for the ordered priorities (validated: monotone, ≥2:1).
const PRIORITY_RAMP: Record<Priority, string> = {
  LOW: '#8aa3cc',
  MEDIUM: '#4f72ad',
  HIGH: '#24508f',
  CRITICAL: '#0b1f3a',
};
const NOT_SET = '#94a3b8';
const DESC = [...PRIORITIES].reverse();
const AGE_LABELS = { today: 'Today', '1-3': '1–3 days', '4-7': '4–7 days', over7: 'Over 7 days' };

/** IA §3.3, W17 "My team". */
export function LeadView() {
  return (
    <Load<TeamLeadDashboard> path="team-lead">
      {(d) => {
        const ages = d.ageBands.map((b) => ({ label: AGE_LABELS[b.band], figure: b.figure }));
        return (
          <div className="flex flex-col gap-6">
            <Tiles>
              <FigureTile label="Team open" figure={d.teamOpen} />
              <FigureTile label="Unassigned" figure={d.unassigned} />
              <FigureTile label="Waiting on requester" figure={d.waitingOnRequester} />
              <FigureTile label="Critical and high" figure={d.criticalAndHigh} />
            </Tiles>
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard
                id="workload"
                title="Workload by member"
                chart={<Workload rows={d.workload} />}
                table={<WorkloadTable rows={d.workload} />}
              />
              <ChartCard
                id="ages"
                title="Age of open tickets"
                chart={<BarList rows={ages} />}
                table={<BarTable rows={ages} label="Age" caption="Open team tickets by age" />}
              />
            </div>
            <TicketRows
              title="Unassigned team tickets: oldest first"
              items={d.unassignedTickets}
              more={{ to: figureLink(d.unassigned), label: 'Open team queue' }}
              empty="Every team ticket has someone on it."
            />
          </div>
        );
      }}
    </Load>
  );
}

type WorkloadRow = TeamLeadDashboard['workload'][number];
const memberName = (r: WorkloadRow) => r.assignee?.name ?? 'Unassigned';
const notSet = (r: WorkloadRow) =>
  r.total.count - PRIORITIES.reduce((n, p) => n + (r.byPriority[p]?.count ?? 0), 0);

/** Stacked bars per member, split by priority; each row opens that member's slice of the queue. */
function Workload({ rows }: { rows: WorkloadRow[] }) {
  if (!rows.length) return <p className="text-slate-600">No open team tickets.</p>;
  const max = Math.max(...rows.map((r) => r.total.count), 1);
  return (
    <>
      <ul
        aria-label="Legend"
        className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700"
      >
        {DESC.map((p) => (
          <li key={p} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-3 rounded-sm"
              style={{ background: PRIORITY_RAMP[p] }}
            />
            {PRIORITY_META[p].label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-sm" style={{ background: NOT_SET }} />
          Not set
        </li>
      </ul>
      <ul className="space-y-1">
        {rows.map((r) => {
          const parts = [
            ...DESC.map((p) => ({
              key: p,
              n: r.byPriority[p]?.count ?? 0,
              color: PRIORITY_RAMP[p],
            })),
            { key: 'none', n: notSet(r), color: NOT_SET },
          ].filter((x) => x.n > 0);
          return (
            <li key={r.assignee?.id ?? 'none'}>
              <Link
                to={figureLink(r.total)}
                aria-label={`${memberName(r)}, ${r.total.count} open tickets, open the list`}
                className="grid grid-cols-[minmax(6rem,10rem)_1fr_3rem] items-center gap-3 rounded px-1 py-1 hover:bg-navy-50"
              >
                <span className="truncate text-sm text-slate-700">{memberName(r)}</span>
                <span
                  className="flex h-3 gap-0.5"
                  style={{ width: `${(r.total.count / max) * 100}%` }}
                >
                  {parts.map((x, i) => (
                    <span
                      key={x.key}
                      className={i === parts.length - 1 ? 'rounded-r' : undefined}
                      style={{ flexGrow: x.n, background: x.color }}
                    />
                  ))}
                </span>
                <span className="text-right text-sm font-semibold tabular-nums">
                  {r.total.count}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function WorkloadTable({ rows }: { rows: WorkloadRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Open team tickets per member and priority</caption>
        <thead className="border-b border-slate-200 text-slate-700">
          <tr>
            <th scope="col" className="py-2">
              Member
            </th>
            {DESC.map((p) => (
              <th key={p} scope="col" className="py-2 text-right">
                {PRIORITY_META[p].label}
              </th>
            ))}
            <th scope="col" className="py-2 text-right">
              Not set
            </th>
            <th scope="col" className="py-2 text-right">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.assignee?.id ?? 'none'} className="border-b border-slate-100 last:border-0">
              <th scope="row" className="py-2 font-normal">
                {memberName(r)}
              </th>
              {DESC.map((p) => {
                const f = r.byPriority[p];
                return (
                  <td key={p} className="py-2 text-right tabular-nums">
                    {f ? (
                      <Link to={figureLink(f)} className="text-navy-700 underline">
                        {f.count}
                      </Link>
                    ) : (
                      0
                    )}
                  </td>
                );
              })}
              <td className="py-2 text-right tabular-nums">{notSet(r)}</td>
              <td className="py-2 text-right tabular-nums">
                <Link to={figureLink(r.total)} className="font-semibold text-navy-700 underline">
                  {r.total.count}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** IA §3.4, W18 "Triage". */
export function TriageView() {
  return (
    <Load<TriageDashboard> path="triage">
      {(d) => {
        const systems = d.bySystem.map((s) => ({ label: s.name, figure: s.figure }));
        const categories = d.byCategory.map((s) => ({ label: s.name, figure: s.figure }));
        return (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <FigureTile label="Needs triage" figure={d.needsTriage} />
              <OldestWaiting oldest={d.oldestWaiting} />
              <FigureTile label="Received today" figure={d.receivedToday} />
            </div>
            <TicketRows
              title="Needs triage: oldest first"
              items={d.tickets}
              more={{ to: figureLink(d.needsTriage), label: 'Open triage queue' }}
              empty="No tickets are waiting for triage."
            />
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard
                id="intake-system"
                title="Today's intake by system"
                chart={<BarList rows={systems} />}
                table={
                  <BarTable
                    rows={systems}
                    label="System"
                    caption="Tickets received today by system"
                  />
                }
              />
              <ChartCard
                id="intake-category"
                title="Today's intake by category"
                chart={<BarList rows={categories} />}
                table={
                  <BarTable
                    rows={categories}
                    label="Category"
                    caption="Tickets received today by category"
                  />
                }
              />
            </div>
          </div>
        );
      }}
    </Load>
  );
}

function OldestWaiting({ oldest }: { oldest: TriageDashboard['oldestWaiting'] }) {
  // Read the clock once per mount; render must stay pure.
  const [now] = useState(() => Date.now());
  const minutes = oldest.submittedAt
    ? Math.round((now - Date.parse(oldest.submittedAt)) / 60_000)
    : null;
  return (
    <ValueTile
      label="Oldest waiting"
      value={formatMinutes(minutes)}
      to={listLink(oldest.listQuery)}
    />
  );
}

const PERIOD_LABELS: Record<(typeof DASHBOARD_PERIODS)[number], string> = {
  this_month: 'This month',
  last_month: 'Last month',
  this_quarter: 'This quarter',
  this_year: 'This year',
};

const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** IA §3.5, W18 "Overview": every figure covers the tickets submitted in the period. */
export function OverviewView() {
  const [params, setParams] = useSearchParams();
  const { data: me } = useSession();
  const period = params.get('period') ?? 'this_month';
  const officeId = params.get('officeId') ?? '';
  const set = (k: string, v: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (v) n.set(k, v);
      else n.delete(k);
      return n;
    });
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2">
          <span className="text-sm font-medium">Period</span>
          <NativeSelect
            className="w-auto"
            value={period}
            onChange={(e) => set('period', e.target.value)}
          >
            {DASHBOARD_PERIODS.map((p) => (
              <option key={p} value={p}>
                {PERIOD_LABELS[p]}
              </option>
            ))}
          </NativeSelect>
        </label>
        {/* Only administrators can list offices; Management sees its own scope. */}
        {can(me, 'admin.offices') && (
          <OfficePicker value={officeId} onChange={(v) => set('officeId', v)} />
        )}
      </div>
      <Load<ManagementDashboard>
        path="management"
        params={{ period, ...(officeId && { officeId }) }}
      >
        {(d) => <Overview d={d} />}
      </Load>
    </div>
  );
}

function OfficePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const offices = useOffices();
  return (
    <label className="flex items-center gap-2">
      <span className="text-sm font-medium">Office</span>
      <NativeSelect className="w-auto" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All offices in my scope</option>
        {offices.data
          ?.filter((o) => o.isActive)
          .map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
      </NativeSelect>
    </label>
  );
}

function Overview({ d }: { d: ManagementDashboard }) {
  const navigate = useNavigate();
  const weeks = d.perWeek.map((w) => ({ ...w, label: shortDate(w.from), count: w.figure.count }));
  const systems = d.topSystems.map((s) => ({ label: s.name, figure: s.figure }));
  const categories = d.topCategories.map((s) => ({ label: s.name, figure: s.figure }));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <FigureTile label="Submitted" figure={d.submitted} />
        <FigureTile label="Of those, closed" figure={d.closed} />
        <FigureTile label="Still open" figure={d.stillOpen} />
        <ValueTile
          label="Median first response"
          value={formatMinutes(d.medianFirstResponse.minutes)}
          to={listLink(d.medianFirstResponse.listQuery)}
          hint="Half were answered faster than this (elapsed time)"
        />
        <ValueTile
          label="Median resolution"
          value={formatMinutes(d.medianResolution.minutes)}
          to={listLink(d.medianResolution.listQuery)}
          hint="Half were resolved faster than this (elapsed time)"
        />
      </div>
      <ChartCard
        id="per-week"
        title="Submitted per week"
        chart={
          <div
            role="img"
            aria-label={`Tickets submitted per week, ${shortDate(d.period.from)} to ${shortDate(d.period.to)}. Use Table for the numbers and links.`}
            className="h-56"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeks} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tick={{ fill: '#475569', fontSize: 12 }}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#475569', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: '#eef3fa' }}
                  formatter={(v) => [v, 'Tickets']}
                  labelFormatter={(_, p) => {
                    const w = p?.[0]?.payload as { from: string; to: string } | undefined;
                    return w ? `${shortDate(w.from)} – ${shortDate(w.to)}` : '';
                  }}
                />
                <Bar
                  dataKey="count"
                  fill="#1b3a6b"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                  className="cursor-pointer"
                  onClick={(_, i) => void navigate(figureLink(d.perWeek[i]!.figure))}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        }
        table={
          <BarTable
            rows={weeks.map((w) => ({
              label: `${shortDate(w.from)} – ${shortDate(w.to)}`,
              figure: w.figure,
            }))}
            label="Week"
            caption="Tickets submitted per week"
          />
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          id="top-systems"
          title="Top systems by tickets"
          chart={<BarList rows={systems} />}
          table={<BarTable rows={systems} label="System" caption="Top systems by tickets" />}
        />
        <ChartCard
          id="top-categories"
          title="Top categories"
          chart={<BarList rows={categories} />}
          table={
            <BarTable rows={categories} label="Category" caption="Top categories by tickets" />
          }
        />
      </div>
    </>
  );
}
