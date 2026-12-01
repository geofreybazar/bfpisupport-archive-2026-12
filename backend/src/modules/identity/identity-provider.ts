// The identity port (FR-068, R-05). Roles and scope live in iSUPPORT tables keyed by userId, so an SSO
// provider can replace the local one without touching authorization.
export type VerifyResult =
  | { ok: true; userId: string }
  | { ok: false; reason: 'INVALID_CREDENTIALS'; userId?: string }
  | {
      ok: false;
      reason: 'ACCOUNT_LOCKED';
      userId: string;
      retryAfterSeconds: number;
      justLocked: boolean;
    };

export abstract class IdentityProvider {
  abstract verify(email: string, password: string): Promise<VerifyResult>;
  abstract hashPassword(password: string): Promise<string>;
}
