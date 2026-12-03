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

// Every P1 route from IA §1. Placeholders are replaced by their story's frontend task.
function Placeholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <p className="text-slate-600">This page is planned and not built yet.</p>
    </>
  );
}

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
      page('/', 'Dashboard'),
      page('/tickets/new', 'New ticket', 'ticket.create'),
      page('/tickets/new/submitted/:ref', 'Ticket submitted', 'ticket.create'),
      page('/my-tickets', 'My tickets', 'ticket.read.own'),
      page('/tickets/:ref', 'Ticket'),
      page('/queue', 'Work queue', 'ticket.work'),
      page('/triage', 'Triage', 'ticket.triage'),
      page('/tickets', 'All tickets', 'ticket.list.scoped'),
      page('/help', 'Help'),
      page('/notifications', 'Notifications'),
      { path: '/profile', element: <ProfilePage /> },
      page('/admin/users', 'Users', 'admin.users'),
      page('/admin/users/:id', 'User', 'admin.users'),
      page('/admin/offices', 'Offices', 'admin.offices'),
      page('/admin/teams', 'Teams', 'admin.teams'),
      page('/admin/systems', 'Systems', 'admin.catalog'),
      page('/admin/categories', 'Categories', 'admin.catalog'),
      page('/admin/settings', 'Settings', 'admin.settings'),
      page('/admin/audit', 'Audit log', 'audit.read'),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
