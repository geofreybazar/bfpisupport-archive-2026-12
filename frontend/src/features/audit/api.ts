import { MANILA_OFFSET_MS, type AuditAction } from '@isupport/shared';

export interface AuditItem {
  id: string;
  occurredAt: string;
  action: AuditAction;
  actor: { id: string; name: string; email: string; office: string } | null;
  actorEmailHash: string | null;
  targetType: string;
  targetId: string;
  targetLabel: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ipAddress: string | null;
  requestId: string;
}

export const TARGET_TYPES: Record<string, string> = {
  Ticket: 'Ticket',
  User: 'User',
  Office: 'Office',
  Unit: 'Unit',
  SupportTeam: 'Team',
  InformationSystem: 'System',
  Category: 'Category',
  Setting: 'Setting',
  Attachment: 'File',
  UserImport: 'Import',
};

/** A Manila calendar date (YYYY-MM-DD), `daysAgo` days before now. */
export const manilaDate = (daysAgo = 0, now = Date.now()) =>
  new Date(now + MANILA_OFFSET_MS - daysAgo * 86_400_000).toISOString().slice(0, 10);

/** The checks the server makes, so the form can say what is wrong before asking (W16). */
export function rangeProblem(from: string, to: string): Record<string, string> {
  if (!from) return { from: 'Choose a start date.' };
  if (!to) return { to: 'Choose an end date.' };
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (days < 0) return { to: 'The end date must be on or after the start date.' };
  if (days > 366) return { to: 'Choose a range of up to 366 days.' };
  return {};
}

const show = (v: unknown) =>
  v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v);

/** Before/after rows for the drawer: every field in either, changed or not. */
export function diffRows(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
) {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  return keys.map((field) => ({
    field,
    before: show(before?.[field]),
    after: show(after?.[field]),
    changed: show(before?.[field]) !== show(after?.[field]),
  }));
}
