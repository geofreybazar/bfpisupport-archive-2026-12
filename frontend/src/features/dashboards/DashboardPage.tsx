import { Link, useSearchParams } from 'react-router';
import { MANILA_OFFSET_MS, type RequesterDashboard as RequesterData } from '@isupport/shared';
import { Plus } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/common/PageHeader';
import { can, useSession } from '@/features/auth/session';
import { useDashboard, VIEWS, type DashboardView } from './api';
import { RequesterDashboard } from './requester/RequesterDashboard';
import { AgentView, LeadView, OverviewView, TriageView } from './StaffDashboards';

const PANELS: Record<DashboardView, () => React.ReactNode> = {
  agent: AgentView,
  lead: LeadView,
  triage: TriageView,
  overview: OverviewView,
  mine: RequesterDashboard,
};

function greeting(now = Date.now()) {
  const hour = new Date(now + MANILA_OFFSET_MS).getUTCHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** S02 (FR-050, W17–W18): each role's dashboard, with role tabs for users who hold several. */
export function DashboardPage() {
  const { data: me } = useSession();
  const [params, setParams] = useSearchParams();
  const views = VIEWS.filter((v) => can(me, v.permission));
  const staff = views.length > 1;
  // Staff can raise tickets too: if one waits for their reply, "My tickets" opens first (W17).
  const mine = useDashboard<RequesterData>('requester', {}, staff && !params.get('view'));
  const asked = views.find((v) => v.view === params.get('view'))?.view;

  const header = (
    <PageHeader
      title={me ? `${greeting()}, ${me.rankOrPosition} ${me.lastName}` : 'Dashboard'}
      actions={
        <Link to="/tickets/new" className={buttonVariants()}>
          <Plus aria-hidden /> New ticket
        </Link>
      }
    />
  );
  if (!staff)
    return (
      <>
        {header}
        <RequesterDashboard />
      </>
    );
  if (!asked && mine.isLoading)
    return (
      <>
        {header}
        <Skeleton className="h-48 w-full" />
      </>
    );
  const current: DashboardView =
    asked ?? ((mine.data?.waiting.count ?? 0) > 0 ? 'mine' : views[0]!.view);

  return (
    <>
      {header}
      <Tabs value={current} onValueChange={(v) => setParams({ view: String(v) })} className="gap-4">
        <TabsList
          variant="line"
          aria-label="Dashboards"
          className="w-full justify-start overflow-x-auto border-b border-slate-200"
        >
          {views.map((v) => (
            <TabsTrigger key={v.view} value={v.view} className="flex-none px-3 text-base">
              {v.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {views.map((v) => {
          const Panel = PANELS[v.view];
          return (
            <TabsContent key={v.view} value={v.view} className="text-base">
              {v.view === current && <Panel />}
            </TabsContent>
          );
        })}
      </Tabs>
    </>
  );
}
