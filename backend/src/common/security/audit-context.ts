import type { Request } from 'express';
import type { Actor } from './actor.js';

/** The who/where of an audited change, passed from controllers into services. */
export interface AuditContext {
  actorId: string;
  requestId: string;
  ipAddress: string | null;
}

export const auditContext = (req: Request, actor: Actor): AuditContext => ({
  actorId: actor.userId,
  requestId: req.requestId ?? 'unknown',
  ipAddress: req.ip ?? null,
});
