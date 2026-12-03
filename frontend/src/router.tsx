import type { ReactNode } from 'react';
import { createBrowserRouter } from 'react-router';
import type { Permission } from '@isupport/shared';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/common/PageHeader';
import { GuestOnly, RequireAuth, RequirePermission } from '@/features/auth/guards';
import { ChangePasswordPage } from '@/features/auth/pages/ChangePasswordPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { SignInPage } from '@/features/auth/pages/SignInPage';
import { NotFoundPage } from '@/pages/system/SystemPages';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { AuditLogPage } from '@/features/audit/AuditLogPage';
import { DashboardPage } from '@/features/dashboards/DashboardPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { NewTicketPage } from '@/features/tickets/new/NewTicketPage';
import { SubmittedPage } from '@/features/tickets/new/SubmittedPage';
import { MyTicketsPage } from '@/features/tickets/mine/MyTicketsPage';
import { TicketDetailPage } from '@/features/tickets/detail/TicketDetailPage';
import { AllTicketsPage, TriagePage, WorkQueuePage } from '@/features/tickets/list/ListPages';
import { UsersListPage } from '@/features/admin/users/UsersListPage';
import { UserDetailPage } from '@/features/admin/users/UserDetailPage';
import { UserImportPage } from '@/features/admin/users/UserImportPage';
import { OfficesPage } from '@/features/admin/offices/OfficesPage';
import { TeamDetailPage, TeamsListPage } from '@/features/admin/teams/TeamsPages';
import { SystemDetailPage, SystemsListPage } from '@/features/admin/systems/SystemsPages';
import {
  CategoriesListPage,
  CategoryDetailPage,
} from '@/features/admin/categories/CategoriesPages';
import { SettingsPage } from '@/features/admin/settings/SettingsPage';

// Every P1 route from IA §1. Placeholders are replaced by their story's frontend task.
function Placeholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <p className="text-slate-600">This page is planned and not built yet.</p>
    </>
  );
}

const guarded = (path: string, permission: Permission, element: ReactNode) => ({
  path,
  element: <RequirePermission permission={permission}>{element}</RequirePermission>,
});

const page = (path: string, title: string, permission?: Permission) => ({
  path,
  element: permission ? (
    <RequirePermission permission={permission}>
      <Placeholder title={title} />
    </RequirePermission>
  ) : (
    <Placeholder title={title} />
  ),
});

export const router = createBrowserRouter([
  {
    path: '/sign-in',
    element: (
      <GuestOnly>
        <SignInPage />
      </GuestOnly>
    ),
  },
  {
    path: '/forgot-password',
    element: (
      <GuestOnly>
        <ForgotPasswordPage />
      </GuestOnly>
    ),
  },
  { path: '/reset-password/:token', element: <ResetPasswordPage /> },
  {
    path: '/change-password',
    element: (
      <RequireAuth>
        <ChangePasswordPage />
      </RequireAuth>
    ),
  },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { path: '/', element: <DashboardPage /> },
      guarded('/tickets/new', 'ticket.create', <NewTicketPage />),
      guarded('/tickets/new/submitted/:ref', 'ticket.create', <SubmittedPage />),
      guarded('/my-tickets', 'ticket.read.own', <MyTicketsPage />),
      // Visibility is decided by the server (404 when the ticket is not yours to see).
      { path: '/tickets/:ref', element: <TicketDetailPage /> },
      guarded('/queue', 'ticket.work', <WorkQueuePage />),
      guarded('/triage', 'ticket.triage', <TriagePage />),
      guarded('/tickets', 'ticket.list.scoped', <AllTicketsPage />),
      page('/help', 'Help'),
      { path: '/notifications', element: <NotificationsPage /> },
      { path: '/profile', element: <ProfilePage /> },
      guarded('/admin/users', 'admin.users', <UsersListPage />),
      guarded('/admin/users/import', 'admin.users', <UserImportPage />),
      guarded('/admin/users/:id', 'admin.users', <UserDetailPage />),
      guarded('/admin/offices', 'admin.offices', <OfficesPage />),
      guarded('/admin/teams', 'admin.teams', <TeamsListPage />),
      guarded('/admin/teams/:id', 'admin.teams', <TeamDetailPage />),
      guarded('/admin/systems', 'admin.catalog', <SystemsListPage />),
      guarded('/admin/systems/:id', 'admin.catalog', <SystemDetailPage />),
      guarded('/admin/categories', 'admin.catalog', <CategoriesListPage />),
      guarded('/admin/categories/:id', 'admin.catalog', <CategoryDetailPage />),
      guarded('/admin/settings', 'admin.settings', <SettingsPage />),
      guarded('/admin/audit', 'audit.read', <AuditLogPage />),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
