import type { Permission, Role } from '@isupport/shared';

/** The authenticated user, loaded fresh from the database on every request (so role changes apply at once). */
export interface Actor {
  userId: string;
  familyId: string;
  officeId: number;
  officePath: string;
  roles: Role[];
  permissions: Set<Permission>;
  teamIds: number[];
  mustChangePassword: boolean;
  /** An administrator who must use MFA but has not enrolled yet (FR-065b). */
  mfaEnrollmentRequired: boolean;
}

declare module 'express-serve-static-core' {
  interface Request {
    actor?: Actor;
  }
}
