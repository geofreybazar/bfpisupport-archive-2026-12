import type { Prisma } from '../../generated/prisma/client.js';
import type { AuditAction } from '../../generated/prisma/enums.js';
import type { Tx } from '../../prisma/prisma.service.js';

// Services call recordAudit inside the transaction that makes the change, so a change is never saved
// without its audit entry (FR-060, R-17). Ported from FIIS audit.writer.ts.

export interface AuditInput {
  actorId: string | null;
  action: AuditAction;
  targetType: string;
  targetId: string;
  requestId: string;
  officeId?: number | null;
  actorEmailHash?: string | null;
  ipAddress?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

export async function recordAudit(tx: Tx, entry: AuditInput): Promise<void> {
  const { before, after, ...rest } = entry;
  await tx.auditEntry.create({
    data: {
      ...rest,
      ...(before && { before: before as Prisma.InputJsonValue }),
      ...(after && { after: after as Prisma.InputJsonValue }),
    },
  });
}

type AuditValue = string | number | boolean | null;

/** JSON-safe form of a column value (dates and big numbers become strings). */
function auditValue(value: unknown): AuditValue {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return value;
  if (Array.isArray(value)) return value.map(String).join(',');
  return String(value);
}

/**
 * The listed fields of a record. Callers pass an explicit allow-list, so password hashes, tokens and
 * MFA secrets can never reach the audit trail.
 */
export function auditSnapshot<T extends object>(
  record: T,
  fields: readonly (keyof T & string)[],
): Record<string, AuditValue> {
  return Object.fromEntries(fields.map((f) => [f, auditValue(record[f])]));
}

/** Only the listed fields whose value changed: `{ before, after }` holding just those fields. */
export function auditChanges<T extends object>(
  before: T,
  after: T,
  fields: readonly (keyof T & string)[],
): { before: Record<string, AuditValue>; after: Record<string, AuditValue> } {
  const b: Record<string, AuditValue> = {};
  const a: Record<string, AuditValue> = {};
  for (const f of fields) {
    const from = auditValue(before[f]);
    const to = auditValue(after[f]);
    if (from !== to) {
      b[f] = from;
      a[f] = to;
    }
  }
  return { before: b, after: a };
}
