import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { Permission } from '@isupport/shared';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorPage, NotFoundPage } from '@/pages/system/SystemPages';
import { can, useSession } from './session';

/** Signed-in users only; sends others to sign-in and back afterwards. Forced password change wins (FR-065). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { data: me, isLoading, error } = useSession();
  const location = useLocation();
  if (isLoading) return <Skeleton aria-busy="true" aria-label="Loading" className="m-8 h-32" />;
  if (error) return <ErrorPage />;
  if (!me) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  if (me.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  return <>{children}</>;
}

/** UI convenience only; the server enforces (§II). Without the permission the page is "not found" (FR-063). */
export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission;
  children: ReactNode;
}) {
  const { data: me } = useSession();
  return can(me, permission) ? <>{children}</> : <NotFoundPage />;
}
