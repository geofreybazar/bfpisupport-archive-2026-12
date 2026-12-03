import type {
  TicketAttachmentDto,
  TicketDetailRequester,
  TicketSummaryRequester,
  TimelineItem,
} from '@isupport/shared';
import type { Prisma } from '../../../generated/prisma/client.js';

// What each relation may see (FR-041, FR-069a). The requester projection never names the assignee or
// any staff member: support appears as its team name.

const person = {
  select: { id: true, firstName: true, lastName: true, rankOrPosition: true },
} as const;
const fileSelect = {
  where: { redactedAt: null, scanStatus: 'CLEAN' },
  select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
  orderBy: { createdAt: 'asc' },
} as const;

export const ticketDetailInclude = {
  team: { select: { id: true, name: true, leadUserId: true } },
  assignee: person,
  requester: { select: { ...person.select, office: { select: { name: true } } } },
  office: { select: { path: true, name: true } },
  system: { select: { ownerOfficeId: true } },
  attachments: { ...fileSelect, where: { ...fileSelect.where, messageId: null } },
  relatedTo: { select: { referenceNumber: true } },
  linksFrom: {
    where: { type: 'DUPLICATE_OF' },
    select: { to: { select: { referenceNumber: true } } },
  },
} as const;

type DetailRow = Prisma.TicketGetPayload<{ include: typeof ticketDetailInclude }>;
type SummaryRow = Pick<
  DetailRow,
  | 'referenceNumber'
  | 'subject'
  | 'status'
  | 'categoryNameSnapshot'
  | 'systemNameSnapshot'
  | 'submittedAt'
  | 'updatedAt'
>;

const name = (p: { rankOrPosition: string; firstName: string; lastName: string }) =>
  `${p.rankOrPosition} ${p.firstName} ${p.lastName}`;
const files = (rows: { id: string; originalName: string; mimeType: string; sizeBytes: number }[]) =>
  rows.map<TicketAttachmentDto>((a) => ({
    id: a.id,
    name: a.originalName,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
  }));

export const summarySelect = {
  referenceNumber: true,
  subject: true,
  status: true,
  categoryNameSnapshot: true,
  systemNameSnapshot: true,
  submittedAt: true,
  updatedAt: true,
} as const;

export function toRequesterSummary(t: SummaryRow): TicketSummaryRequester {
  return {
    referenceNumber: t.referenceNumber,
    subject: t.subject,
    status: t.status,
    // Names as filed, even if the catalog entry was renamed later (edge case).
    category: { name: t.categoryNameSnapshot },
    system: t.systemNameSnapshot ? { name: t.systemNameSnapshot } : null,
    submittedAt: t.submittedAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

/** `reopenWindowDays` comes from settings; the window is exact N × 24 h from resolution (R-16). */
export function toRequesterDetail(t: DetailRow, reopenWindowDays = 7): TicketDetailRequester {
  return {
    ...toRequesterSummary(t),
    description: t.description,
    requesterUrgency: t.requesterUrgency,
    priority: t.priority,
    team: t.team ? { name: t.team.name } : null,
    resolutionSummary: t.resolutionSummary,
    resolvedAt: t.resolvedAt?.toISOString() ?? null,
    closedAt: t.closedAt?.toISOString() ?? null,
    rejectionReason: t.rejectionReason,
    rejectionNote: t.rejectionNote,
    duplicateOf: t.linksFrom[0]?.to.referenceNumber ?? null,
    relatedTo: t.relatedTo?.referenceNumber ?? null,
    reopenUntil:
      t.status === 'RESOLVED' && t.resolvedAt
        ? new Date(t.resolvedAt.getTime() + reopenWindowDays * 86_400_000).toISOString()
        : null,
    version: t.version,
    attachments: files(t.attachments),
  };
}

/** Staff see who asked, who holds it and the routing flags. US3 (T109) extends this view. */
export function toStaffDetail(t: DetailRow, reopenWindowDays = 7) {
  return {
    ...toRequesterDetail(t, reopenWindowDays),
    view: 'staff' as const,
    team: t.team,
    assignee: t.assignee ? { id: t.assignee.id, name: name(t.assignee) } : null,
    requester: { id: t.requester.id, name: name(t.requester), office: t.requester.office.name },
    office: { name: t.office.name },
    needsTriage: t.needsTriage,
    needsReassignment: t.needsReassignment,
  };
}

export const timelineEventSelect = {
  id: true,
  createdAt: true,
  type: true,
  fromStatus: true,
  toStatus: true,
  data: true,
  visibleToRequester: true,
  actor: person,
} as const;

export const timelineMessageInclude = {
  author: person,
  attachments: fileSelect,
} as const;

type EventRow = Prisma.TicketEventGetPayload<{ select: typeof timelineEventSelect }>;
type MessageRow = Prisma.MessageGetPayload<{ include: typeof timelineMessageInclude }>;

export interface Viewer {
  userId: string;
  staff: boolean;
  /** Shown to the requester in place of any staff name. */
  teamName: string | null;
}

/** Messages and events, oldest first, filtered and named for the viewer (FR-008, FR-041, FR-069a). */
export function toTimeline(events: EventRow[], messages: MessageRow[], v: Viewer): TimelineItem[] {
  const who = (p: Parameters<typeof name>[0] & { id: string }) =>
    p.id === v.userId
      ? 'You'
      : v.staff
        ? name(p)
        : `Support team${v.teamName ? `: ${v.teamName}` : ''}`;

  const items: TimelineItem[] = [
    ...events
      // A message is its own timeline entry; its MESSAGE_ADDED event is history only.
      .filter((e) => e.type !== 'MESSAGE_ADDED' && (v.staff || e.visibleToRequester))
      .map<TimelineItem>((e) => ({
        type: 'event',
        id: e.id,
        at: e.createdAt.toISOString(),
        eventType: e.type,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        actor: e.actor ? who(e.actor) : 'iSUPPORT',
        data: v.staff ? (e.data as Record<string, unknown>) : requesterEventData(e.data),
      })),
    ...messages
      .filter((m) => v.staff || m.kind === 'PUBLIC_REPLY')
      .map<TimelineItem>((m) => ({
        type: 'message',
        id: m.id,
        at: m.createdAt.toISOString(),
        kind: m.kind,
        // A redacted body already holds "[Redacted by support on …]" (R-18).
        body: m.body,
        author: who(m.author),
        mine: m.authorId === v.userId,
        attachments: m.redactedAt ? [] : files(m.attachments),
      })),
  ];
  return items.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

// Event payloads may reference staff (assignee ids, names); requesters get only the allow-listed keys.
const REQUESTER_EVENT_KEYS = new Set(['teamName', 'triage', 'reason', 'priority']);
function requesterEventData(data: Prisma.JsonValue): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  return Object.fromEntries(Object.entries(data).filter(([k]) => REQUESTER_EVENT_KEYS.has(k)));
}
