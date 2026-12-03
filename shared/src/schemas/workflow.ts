import { z } from 'zod';
import { PRIORITIES, REJECTION_REASONS, TICKET_STATUSES } from '../enums.js';
import type { Priority, TicketStatus } from '../enums.js';
import { pageQuery, sortParam } from './list.js';
import { REFERENCE_PATTERN } from './tickets.js';

// Triage and assignment (US2, FR-020–FR-024). Every mutation carries expectedVersion (R-13).
const expectedVersion = z.number().int().min(1);
const id = z.number().int().positive();
const reference = z
  .string()
  .trim()
  .toUpperCase()
  .regex(REFERENCE_PATTERN, 'Enter a reference like ISP-2026-000123.');
const note = z.string().trim().min(1).max(1000, 'Keep the note to 1,000 characters or fewer.');

export const assignInput = z.strictObject({
  expectedVersion,
  teamId: id,
  assigneeId: z.uuid().nullable().default(null),
  priority: z.enum(PRIORITIES, { message: 'Choose a priority.' }),
});

export const reclassifyInput = z
  .strictObject({
    expectedVersion,
    categoryId: id.optional(),
    systemId: id.nullable().optional(),
  })
  .refine((v) => v.categoryId !== undefined || v.systemId !== undefined, {
    message: 'Change the category or the system.',
    path: ['categoryId'],
  });

export const setPriorityInput = z.strictObject({ expectedVersion, priority: z.enum(PRIORITIES) });

const rejection = {
  reason: z.enum(REJECTION_REASONS, { message: 'Choose a reason.' }),
  note: note.optional(),
  duplicateOfReference: reference.optional(),
};
const duplicateNeedsOriginal = (v: { reason: string; duplicateOfReference?: string }) =>
  v.reason !== 'DUPLICATE' || !!v.duplicateOfReference;
const duplicateIssue = {
  message: 'Enter the reference of the original ticket.',
  path: ['duplicateOfReference'],
};

// PO decision 2026-12-03: "Other" always tells the requester why.
const otherNeedsNote = (v: { reason: string; note?: string }) => v.reason !== 'OTHER' || !!v.note;
const noteIssue = { message: 'Tell the requester why (required for "Other").', path: ['note'] };

export const rejectInput = z
  .strictObject({ expectedVersion, ...rejection })
  .refine(duplicateNeedsOriginal, duplicateIssue)
  .refine(otherNeedsNote, noteIssue);

export const linkInput = z.strictObject({
  type: z.literal('RELATED_TO'),
  targetReference: reference,
});

const bulkItems = z
  .array(z.strictObject({ reference, expectedVersion }))
  .min(1)
  .max(100, 'Select up to 100 tickets at a time.');

export const bulkRejectInput = z
  .strictObject({ items: bulkItems, ...rejection })
  .refine(duplicateNeedsOriginal, duplicateIssue)
  .refine(otherNeedsNote, noteIssue);

export const bulkAssignInput = z.strictObject({
  items: bulkItems,
  teamId: id,
  priority: z.enum(PRIORITIES).optional(),
});

/** Query arrays arrive as `a,b` or repeated keys; both become an array. */
const many = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (v) =>
      v === undefined ? undefined : (Array.isArray(v) ? v : String(v).split(',')).filter(Boolean),
    z.array(item).optional(),
  );

export const TICKET_LIST_PRESETS = ['queue_me', 'queue_team', 'triage', 'all'] as const;

export const ticketListQuery = pageQuery.extend({
  preset: z.enum(TICKET_LIST_PRESETS).default('all'),
  status: many(z.enum(TICKET_STATUSES)),
  priority: many(z.enum(PRIORITIES)),
  teamId: z.coerce.number().int().positive().optional(),
  systemId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  officeId: z.coerce.number().int().positive().optional(),
  needsReassignment: z.stringbool().optional(),
  q: z.string().trim().max(100).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sort: sortParam(['submittedAt', 'updatedAt', 'priority']).prefault('-updatedAt'),
});

export type AssignInput = z.infer<typeof assignInput>;
export type ReclassifyInput = z.infer<typeof reclassifyInput>;
export type SetPriorityInput = z.infer<typeof setPriorityInput>;
export type RejectInput = z.infer<typeof rejectInput>;
export type LinkInput = z.infer<typeof linkInput>;
export type BulkRejectInput = z.infer<typeof bulkRejectInput>;
export type BulkAssignInput = z.infer<typeof bulkAssignInput>;
export type TicketListQuery = z.infer<typeof ticketListQuery>;

/** A row of the staff lists (W5). */
export interface TicketSummaryStaff {
  referenceNumber: string;
  subject: string;
  status: TicketStatus;
  priority: Priority | null;
  requesterUrgency: Priority | null;
  category: { name: string };
  system: { name: string } | null;
  team: { id: number; name: string } | null;
  assignee: { id: string; name: string } | null;
  requester: { name: string };
  office: { name: string };
  needsTriage: boolean;
  needsReassignment: boolean;
  submittedAt: string;
  updatedAt: string;
  version: number;
}

/** Per-item outcome of a bulk action (data-model § State transitions). */
export interface BulkResult {
  reference: string;
  ok: boolean;
  code?: string;
  message?: string;
}

// ── Working a ticket (US3, FR-022, FR-025, FR-031) ─────────────────────────────
const reason = z
  .string()
  .trim()
  .min(1, 'Give a reason.')
  .max(1000, 'Keep the reason to 1,000 characters or fewer.');

export const versionOnlyInput = z.strictObject({ expectedVersion });

export const awaitRequesterInput = z.strictObject({
  expectedVersion,
  message: z.string().trim().min(1, 'Write the question for the requester.').max(5000),
});

export const resolveInput = z.strictObject({
  expectedVersion,
  resolutionSummary: z
    .string()
    .trim()
    .min(10, 'Describe the fix in at least 10 characters; the requester sees this.')
    .max(5000),
});

export const reassignInput = z
  .strictObject({
    expectedVersion,
    teamId: id.optional(),
    assigneeId: z.uuid().nullable().optional(),
    reason,
  })
  .refine((v) => v.teamId !== undefined || v.assigneeId !== undefined, {
    message: 'Choose a new team or assignee.',
    path: ['teamId'],
  });

export const escalateInput = z
  .strictObject({
    expectedVersion,
    reason,
    priority: z.enum(PRIORITIES).optional(),
    teamId: id.optional(),
    toLead: z.boolean().optional(),
  })
  .refine((v) => v.priority || v.teamId || v.toLead, {
    message: 'Choose at least one: a higher priority, a higher-tier team or the Team Lead.',
    path: ['priority'],
  });

export const REDACTION_TARGETS = ['description', 'message', 'attachment'] as const;
export const redactionInput = z
  .strictObject({
    target: z.enum(REDACTION_TARGETS),
    targetId: z.uuid().optional(),
    reason,
  })
  .refine((v) => v.target === 'description' || !!v.targetId, {
    message: 'Choose the message or file to remove.',
    path: ['targetId'],
  });

export type AwaitRequesterInput = z.infer<typeof awaitRequesterInput>;
export type ResolveInput = z.infer<typeof resolveInput>;
export type ReassignInput = z.infer<typeof reassignInput>;
export type EscalateInput = z.infer<typeof escalateInput>;
export type RedactionInput = z.infer<typeof redactionInput>;

export const reopenInput = z.strictObject({
  expectedVersion,
  reason: z
    .string()
    .trim()
    .min(1, 'Tell support what is still wrong.')
    .max(1000, 'Keep the reason to 1,000 characters or fewer.'),
});
export type ReopenInput = z.infer<typeof reopenInput>;
