import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Permission, Role } from '@isupport/shared';
import { useEffect } from 'react';
import { http, sessionEvents, ApiClientError } from '@/service/http';

export interface Me {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  middleName: string | null;
  rankOrPosition: string;
  contactNumber: string | null;
  passwordChangedAt: string | null;
  mfaEnabledAt: string | null;
  office: { id: number; name: string; code: string };
  roles: Role[];
  permissions: Permission[];
  mustChangePassword: boolean;
  mfaEnrollmentRequired: boolean;
}

export const ME_KEY = ['auth', 'me'] as const;

/** The signed-in user, or null when signed out. */
export function useSession() {
  const qc = useQueryClient();
  useEffect(() => {
    const onExpired = () => qc.setQueryData(ME_KEY, null);
    sessionEvents.addEventListener('expired', onExpired);
    return () => sessionEvents.removeEventListener('expired', onExpired);
  }, [qc]);

  return useQuery({
    queryKey: ME_KEY,
    queryFn: async (): Promise<Me | null> => {
      try {
        return (await http.get<Me>('/auth/me')).data;
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export const can = (me: Me | null | undefined, permission: Permission): boolean =>
  !!me?.permissions.includes(permission);
