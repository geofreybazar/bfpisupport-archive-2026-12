import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Home,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Ticket,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { ME_KEY, useSession } from '@/features/auth/session';
import { http } from '@/service/http';
import { cn } from '@/lib/utils';
import { isRequesterOnly, NEW_TICKET, visibleNav, type NavGroup } from './nav';

const RAIL_KEY = 'isupport.sidebar.collapsed';

/** IA §2.1: navy top bar with the brand rule, collapsible sidebar, mobile drawer, requester tab bar. */
export function AppShell() {
  const { data: me } = useSession();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(RAIL_KEY) === '1');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const permissions = me?.permissions ?? [];
  const groups = visibleNav(permissions);
  const requesterOnly = isRequesterOnly(permissions);

  const toggleRail = () => {
    setCollapsed((c) => {
      localStorage.setItem(RAIL_KEY, c ? '0' : '1');
      return !c;
    });
  };

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-white px-3 py-2 text-navy-700 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-40 border-b-[3px] border-brand-red bg-navy-900 text-white">
        <div className="flex h-14 items-center gap-2 px-3 md:px-4">
          <Button
            variant="ghost"
            size="icon"
            className={cn('text-white hover:bg-navy-800 md:hidden', requesterOnly && 'hidden')}
            aria-label="Open navigation"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden text-white hover:bg-navy-800 md:inline-flex"
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            aria-expanded={!collapsed}
            onClick={toggleRail}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
          <Link to="/" className="flex items-center gap-2 font-bold tracking-tight">
            <span aria-hidden className="size-6 rounded-full border-2 border-brand-gold" />
            iSUPPORT
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <NavLink
              to="/notifications"
              aria-label="Notifications"
              className="inline-flex size-9 items-center justify-center rounded-md hover:bg-navy-800"
            >
              <Bell aria-hidden className="size-5" />
            </NavLink>
            <UserMenu />
          </div>
        </div>
      </header>

      <div className="flex">
        <nav
          aria-label="Main"
          className={cn(
            'sticky top-[59px] hidden h-[calc(100dvh-59px)] shrink-0 overflow-y-auto bg-navy-900 text-navy-200 md:block',
            collapsed ? 'w-16' : 'w-62',
          )}
        >
          <SidebarContent groups={groups} collapsed={collapsed} />
        </nav>

        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent side="left" className="w-72 border-none bg-navy-900 p-0 text-navy-200">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <nav aria-label="Main" onClick={() => setDrawerOpen(false)}>
              <SidebarContent groups={groups} collapsed={false} />
            </nav>
          </SheetContent>
        </Sheet>

        <main
          id="main"
          tabIndex={-1}
          className={cn(
            'min-w-0 flex-1 p-4 md:p-6 xl:p-8',
            // --bottom-bar: the mobile tab bar's height, so sticky page actions sit above it.
            requesterOnly && 'pb-24 [--bottom-bar:2.8125rem] md:pb-8 md:[--bottom-bar:0px]',
          )}
        >
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>

      {requesterOnly && <RequesterTabBar />}
    </div>
  );
}

function SidebarContent({ groups, collapsed }: { groups: NavGroup[]; collapsed: boolean }) {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex min-h-10 items-center gap-3 rounded-md px-3 py-2 hover:bg-navy-800 hover:text-white',
      isActive && 'bg-navy-800 font-semibold text-white',
      collapsed && 'justify-center px-0',
    );
  return (
    <div className="space-y-4 p-3">
      <Link
        to={NEW_TICKET.to}
        className={cn(
          'flex h-10 items-center justify-center gap-2 rounded-md bg-white font-medium text-navy-700 hover:bg-navy-50',
        )}
        aria-label={collapsed ? NEW_TICKET.label : undefined}
      >
        <Plus aria-hidden className="size-4" />
        {!collapsed && NEW_TICKET.label}
      </Link>
      {groups.map((g, i) => (
        <div key={g.label ?? i}>
          {g.label && !collapsed && (
            <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-navy-200 uppercase">
              {g.label}
            </p>
          )}
          <ul className="space-y-0.5">
            {g.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  className={linkClass}
                  aria-label={collapsed ? item.label : undefined}
                >
                  <item.icon aria-hidden className="size-4 shrink-0" />
                  {!collapsed && item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Mobile bottom tabs for requester-only users: Home, My tickets, New, Alerts (IA §2.1). */
function RequesterTabBar() {
  const tab = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 text-xs',
      isActive ? 'text-navy-700' : 'text-slate-600',
    );
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white md:hidden"
    >
      <NavLink to="/" end className={tab}>
        <Home aria-hidden className="size-5" />
        Home
      </NavLink>
      <NavLink to="/my-tickets" className={tab}>
        <Ticket aria-hidden className="size-5" />
        My tickets
      </NavLink>
      <NavLink to="/tickets/new" className={tab}>
        <Plus aria-hidden className="size-5" />
        New
      </NavLink>
      <NavLink to="/notifications" className={tab}>
        <Bell aria-hidden className="size-5" />
        Alerts
      </NavLink>
    </nav>
  );
}

function UserMenu() {
  const { data: me } = useSession();
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!me) return null;
  const initials = `${me.firstName[0] ?? ''}${me.lastName[0] ?? ''}`;

  const signOut = async () => {
    await http.post('/auth/sign-out').catch(() => undefined);
    qc.setQueryData(ME_KEY, null);
    qc.clear();
    void navigate('/sign-in');
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${me.firstName} ${me.lastName}`}
        className="inline-flex size-9 items-center justify-center rounded-full bg-navy-700 text-xs font-semibold hover:bg-navy-600"
      >
        {initials}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {me.firstName} {me.lastName}
            <span className="block text-xs font-normal text-slate-600">{me.office.name}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void navigate('/profile')}>My profile</DropdownMenuItem>
        <DropdownMenuItem onClick={() => void signOut()}>
          <LogOut aria-hidden className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
