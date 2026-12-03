import type { Role } from '@isupport/shared';
import { Prisma } from '../../../generated/prisma/client.js';
import type { Actor } from '../../../common/security/actor.js';

// The one place that decides who sees a ticket (FR-069, R-08, authorization-matrix §2). Every ticket,
// attachment, dashboard and report read path goes through these. Invisible means 404, never 403.

export interface VisibleTicket {
  requesterId: string;
  teamId: number | null;
  office: { path: string };
  system: { ownerOfficeId: number } | null;
}

const OVERSIGHT: Role[] = ['TRIAGE_OFFICER', 'ADMINISTRATOR', 'MANAGEMENT', 'AUDITOR'];
const has = (actor: Actor, roles: Role[]) => actor.roles.some((r) => roles.includes(r));

type Clause =
  | { requesterId: string }
  | { teamId: { in: number[] } }
  | { office: { path: { startsWith: string } } }
  | { system: { ownerOfficeId: number } };

/** Prisma `where` for lists: the OR of every relation the actor can hold. */
export function ticketVisibilityWhere(actor: Actor): { OR: Clause[] } {
  const OR: Clause[] = [{ requesterId: actor.userId }];
  if (actor.teamIds.length) OR.push({ teamId: { in: actor.teamIds } });
  if (has(actor, OVERSIGHT)) OR.push({ office: { path: { startsWith: actor.officePath } } });
  if (has(actor, ['SYSTEM_OWNER'])) OR.push({ system: { ownerOfficeId: actor.officeId } });
  return { OR };
}

/** `ticketVisibilityWhere` as SQL over `"Ticket" t`, for aggregates Prisma cannot express. */
export function ticketVisibilitySql(actor: Actor): Prisma.Sql {
  const or = [Prisma.sql`t."requesterId" = ${actor.userId}::uuid`];
  if (actor.teamIds.length) or.push(Prisma.sql`t."teamId" IN (${Prisma.join(actor.teamIds)})`);
  if (has(actor, OVERSIGHT))
    or.push(
      Prisma.sql`t."officeId" IN (SELECT id FROM "Office" WHERE path LIKE ${`${actor.officePath}%`})`,
    );
  if (has(actor, ['SYSTEM_OWNER']))
    or.push(
      Prisma.sql`t."systemId" IN (SELECT id FROM "InformationSystem" WHERE "ownerOfficeId" = ${actor.officeId})`,
    );
  return Prisma.sql`(${Prisma.join(or, ' OR ')})`;
}

/** Any relation other than being the requester: sees internal notes and the staff projection. */
export function seesStaffView(actor: Actor, t: VisibleTicket): boolean {
  return (
    (t.teamId !== null && actor.teamIds.includes(t.teamId)) ||
    (has(actor, OVERSIGHT) && t.office.path.startsWith(actor.officePath)) ||
    (has(actor, ['SYSTEM_OWNER']) && t.system?.ownerOfficeId === actor.officeId)
  );
}

export function canSeeTicket(actor: Actor, t: VisibleTicket): boolean {
  return t.requesterId === actor.userId || seesStaffView(actor, t);
}

/** The relation fields `canSeeTicket` needs, for a Prisma `select`. */
export const visibilitySelect = {
  requesterId: true,
  teamId: true,
  office: { select: { path: true } },
  system: { select: { ownerOfficeId: true } },
} as const;
