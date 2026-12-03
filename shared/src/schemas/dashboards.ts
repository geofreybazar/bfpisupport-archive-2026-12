import { z } from 'zod';
import type { Priority } from '../enums.js';
import type { TicketSummaryRequester } from './tickets.js';
import type { TicketSummaryStaff } from './workflow.js';

// Role dashboards (US8, FR-050, W17–W18). Every figure carries the list query it was counted with, so
// the count always equals the total of the list it links to.

/** Query-string values as the UI puts them in a link; arrays are comma-joined. */
export type ListQuery = Record<string, string>;
export interface Figure {
  count: number;
  listQuery: ListQuery;
}
/** A duration, not a count: it links to the tickets it was computed from. */
export interface DurationFigure {
  minutes: number | null;
  listQuery: ListQuery;
}
export interface NamedFigure {
  name: string;
  figure: Figure;
}

export interface RequesterDashboard {
  waiting: Figure & { items: TicketSummaryRequester[] };
  open: Figure & { items: TicketSummaryRequester[] };
  resolved: Figure & { items: TicketSummaryRequester[] };
  closedThisYear: Figure;
}

export interface AgentDashboard {
  assignedToMe: Figure;
  inProgress: Figure;
  waitingOnRequester: Figure;
  resolved: Figure;
  queue: TicketSummaryStaff[];
}

export const AGE_BANDS = ['today', '1-3', '4-7', 'over7'] as const;
export interface TeamLeadDashboard {
  teamOpen: Figure;
  unassigned: Figure;
  waitingOnRequester: Figure;
  criticalAndHigh: Figure;
  workload: {
    assignee: { id: string; name: string } | null;
    total: Figure;
    byPriority: Partial<Record<Priority, Figure>>;
  }[];
  ageBands: { band: (typeof AGE_BANDS)[number]; figure: Figure }[];
  unassignedTickets: TicketSummaryStaff[];
}

export interface TriageDashboard {
  needsTriage: Figure;
  oldestWaiting: { submittedAt: string | null; listQuery: ListQuery };
  receivedToday: Figure;
  bySystem: NamedFigure[];
  byCategory: NamedFigure[];
  tickets: TicketSummaryStaff[];
}

export const DASHBOARD_PERIODS = ['this_month', 'last_month', 'this_quarter', 'this_year'] as const;
export const managementDashboardQuery = z.strictObject({
  period: z.enum(DASHBOARD_PERIODS).default('this_month'),
  officeId: z.coerce.number().int().positive().optional(),
});
export type ManagementDashboardQuery = z.infer<typeof managementDashboardQuery>;

export interface ManagementDashboard {
  period: { from: string; to: string };
  submitted: Figure;
  closed: Figure;
  stillOpen: Figure;
  medianFirstResponse: DurationFigure;
  medianResolution: DurationFigure;
  perWeek: { from: string; to: string; figure: Figure }[];
  topSystems: NamedFigure[];
  topCategories: NamedFigure[];
}
