import { z } from 'zod';
import { MESSAGE_KINDS, PRIORITIES, TICKET_STATUSES } from '../enums.js';
import type {
  MessageKind,
  Priority,
  RejectionReason,
  TicketEventType,
  TicketStatus,
} from '../enums.js';
import { many, pageQuery } from './list.js';

// Ticket intake (US1, FR-001–FR-009). Strict objects: requesterId, status and the rest come from the server.
export const REFERENCE_PATTERN = /^ISP-\d{4}-\d{6,}$/;

const text = (min: number, max: number, what: string) =>
  z
    .string()
    .trim()
    .min(min, `Enter at least ${min} characters for the ${what}.`)
    .max(max, `Keep the ${what} to ${max.toLocaleString('en-PH')} characters or fewer.`);

// The upper bound is the largest `attachment.maxPerMessage` allowed; the live setting is enforced server-side.
const attachmentIds = z.array(z.uuid()).max(20).default([]);

export const createTicketInput = z.strictObject({
  categoryId: z.number().int().positive({ message: 'Choose a category.' }),
  systemId: z.number().int().positive().nullable(),
  subject: text(5, 120, 'subject'),
  description: text(10, 5000, 'description'),
  requesterUrgency: z.enum(PRIORITIES).optional(),
  attachmentIds,
  /** A closed ticket this one follows up (US4 scenario 4, after the reopen window). */
  relatedToReference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(REFERENCE_PATTERN, 'Enter a reference like ISP-2026-000123.')
    .optional(),
});
export type CreateTicketInput = z.infer<typeof createTicketInput>;

export const myTicketsQuery = pageQuery.extend({
  status: many(z.enum(TICKET_STATUSES)),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  q: z.string().trim().max(100).optional(),
});
export type MyTicketsQuery = z.infer<typeof myTicketsQuery>;

export const addMessageInput = z.strictObject({
  kind: z.enum(MESSAGE_KINDS),
  body: text(1, 5000, 'message'),
  attachmentIds,
});
export type AddMessageInput = z.infer<typeof addMessageInput>;

export interface TicketCreated {
  referenceNumber: string;
  status: TicketStatus;
  routedTo: { teamName: string } | 'triage';
}

/** A row of My tickets. Never carries the assignee (FR-069a). */
export interface TicketSummaryRequester {
  referenceNumber: string;
  subject: string;
  status: TicketStatus;
  category: { name: string };
  system: { name: string } | null;
  submittedAt: string;
  updatedAt: string;
}

export interface TicketAttachmentDto {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

/** The requester's view of a ticket: the team name only, no assignee and no internal fields (FR-069a). */
export interface TicketDetailRequester extends TicketSummaryRequester {
  description: string;
  requesterUrgency: Priority | null;
  priority: Priority | null;
  team: { name: string } | null;
  resolutionSummary: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  rejectionReason: RejectionReason | null;
  rejectionNote: string | null;
  /** The original ticket's reference when this one was rejected as its duplicate (FR-024). */
  duplicateOf: string | null;
  /** The closed ticket this one follows up, if any (US4 scenario 4). */
  relatedTo: string | null;
  /** While Resolved: the last moment the requester can reopen (FR-032). */
  reopenUntil: string | null;
  version: number;
  attachments: TicketAttachmentDto[];
}

/** One timeline entry: an event or a message, oldest first (FR-008). */
export type TimelineItem =
  | {
      type: 'event';
      id: string;
      at: string;
      eventType: TicketEventType;
      fromStatus: TicketStatus | null;
      toStatus: TicketStatus | null;
      /** "You", a team name, or "iSUPPORT" for the system; staff also see the person's name. */
      actor: string;
      data: Record<string, unknown>;
    }
  | {
      type: 'message';
      id: string;
      at: string;
      kind: MessageKind;
      body: string;
      author: string;
      mine: boolean;
      attachments: TicketAttachmentDto[];
    };
