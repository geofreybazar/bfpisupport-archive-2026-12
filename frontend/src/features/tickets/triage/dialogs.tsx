import { useState, type FormEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  PRIORITIES,
  PRIORITY_META,
  REJECTION_REASONS,
  REFERENCE_PATTERN,
  type BulkResult,
  type Priority,
  type RejectionReason,
  type TicketDetailRequester,
} from '@isupport/shared';
import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/common/FormField';
import { NativeSelect } from '@/components/common/NativeSelect';
import { http, ApiClientError } from '@/service/http';
import { useCategories, useSystems } from '../api';
import {
  bulkSetPriority,
  postAction,
  useAssignable,
  usePriorityDefinitions,
  type ActionTarget,
  type Outcome,
} from './actions';

interface Base {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** One ticket (single action) or several (bulk, at most 100). */
  targets: ActionTarget[];
  /** Called after a successful single action, or with per-item results after a bulk action. */
  onDone: (results?: BulkResult[]) => void;
}

const items = (targets: ActionTarget[]) =>
  targets.map((t) => ({ reference: t.referenceNumber, expectedVersion: t.version }));

/** The frame every triage dialog shares: title, errors, W14c conflict notice, footer. */
function Shell({
  title,
  description,
  open,
  onOpenChange,
  onSubmit,
  submitLabel,
  danger,
  busy,
  error,
  changed,
  onReview,
  children,
}: {
  title: string;
  description?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (e: FormEvent) => void;
  submitLabel: string;
  danger?: boolean;
  busy: boolean;
  error?: string;
  changed: boolean;
  onReview: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form noValidate onSubmit={onSubmit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {changed && (
            <div role="alert" className="rounded-lg border border-warning-200 bg-warning-50 p-3">
              <p className="flex gap-2 font-medium">
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning-700" />
                This ticket changed while you were working.
              </p>
              <p className="mt-1">Your change was not saved.</p>
              <div className="mt-2 flex gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={onReview}>
                  Review the latest
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="text-danger-700">
              {error}
            </p>
          )}
          {children}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={danger ? 'destructive' : 'default'} disabled={busy}>
              {busy ? 'Working…' : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** State and submit flow shared by the dialogs. */
function useDialogState(targets: ActionTarget[], onDone: Base['onDone']) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [changed, setChanged] = useState(false);
  // After "Review the latest", the next attempt uses the ticket's current version.
  const [version, setVersion] = useState(targets[0]?.version ?? 0);

  const run = async (single: () => Promise<Outcome>, bulk: () => Promise<BulkResult[]>) => {
    setBusy(true);
    setError(undefined);
    try {
      if (targets.length > 1) {
        onDone(await bulk());
      } else {
        const r = await single();
        if (r.ok) onDone();
        else if ('changed' in r) {
          setChanged(true);
          setVersion(r.changed.version);
        } else {
          setErrors(r.fields);
          setError(r.message);
        }
      }
      await qc.invalidateQueries({ queryKey: ['tickets'] });
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const review = () => {
    setChanged(false);
    void qc.invalidateQueries({ queryKey: ['tickets'] });
  };
  return { busy, errors, setErrors, error, changed, version, run, review };
}

const bulkPost = async (path: string, body: object) =>
  (await http.post<{ results: BulkResult[] }>(path, body)).data.results;

function PriorityChoice({
  value,
  onChange,
  error,
  optional,
}: {
  value: Priority | '';
  onChange: (p: Priority | '') => void;
  error?: string;
  optional?: boolean;
}) {
  const defs = usePriorityDefinitions();
  return (
    <fieldset id="field-priority" tabIndex={-1} className="space-y-2">
      <legend className="font-medium">
        Priority{' '}
        <span className="font-normal text-slate-600">{optional ? '(optional)' : '(required)'}</span>
      </legend>
      <div className="grid gap-1">
        {optional && (
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="priority"
              checked={value === ''}
              onChange={() => onChange('')}
              className="size-4 accent-navy-700"
            />
            Keep each ticket's priority
          </label>
        )}
        {PRIORITIES.map((p) => (
          <label key={p} className="flex items-start gap-2">
            <input
              type="radio"
              name="priority"
              checked={value === p}
              onChange={() => onChange(p)}
              className="mt-1 size-4 accent-navy-700"
            />
            <span>
              {PRIORITY_META[p].label}
              <span className="block text-sm text-slate-600">
                {defs.data?.find((d) => d.priority === p)?.definition}
              </span>
            </span>
          </label>
        ))}
      </div>
      {error && <p className="text-danger-700">{error}</p>}
    </fieldset>
  );
}

/** W13 Assign (single) or W14b "Assign team…" (bulk: no assignee, optional priority). */
export function AssignDialog({ open, onOpenChange, targets, onDone }: Base) {
  const first = targets[0]!;
  const bulk = targets.length > 1;
  const teams = useAssignable(first.referenceNumber);
  const s = useDialogState(targets, onDone);
  const defaultTeam = teams.data?.find((t) => t.isDefault);
  const [teamId, setTeamId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [priority, setPriority] = useState<Priority | ''>(first.priority ?? '');
  const chosenTeam = teamId || (defaultTeam ? String(defaultTeam.id) : '');
  const team = teams.data?.find((t) => String(t.id) === chosenTeam);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!chosenTeam) local['teamId'] = 'Choose a team.';
    if (!bulk && !priority) local['priority'] = 'Choose a priority.';
    s.setErrors(local);
    if (Object.keys(local).length) return;
    void s.run(
      () =>
        postAction(`/tickets/${first.referenceNumber}/actions/assign`, {
          expectedVersion: s.version,
          teamId: Number(chosenTeam),
          assigneeId: assigneeId || null,
          priority,
        }),
      () =>
        bulkPost('/tickets/bulk/assign', {
          items: items(targets),
          teamId: Number(chosenTeam),
          ...(priority && { priority }),
        }),
    );
  };

  return (
    <Shell
      title={
        bulk ? `Assign ${targets.length} tickets to a team` : `Assign ${first.referenceNumber}`
      }
      description={
        bulk
          ? undefined
          : `${first.subject}${first.requesterUrgency ? ` · Requester asked: ${PRIORITY_META[first.requesterUrgency].label} (advisory)` : ''}`
      }
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      submitLabel={bulk ? 'Assign tickets' : 'Assign ticket'}
      busy={s.busy}
      error={s.error}
      changed={s.changed}
      onReview={s.review}
    >
      <FormField
        name="teamId"
        label="Team"
        required
        hint={defaultTeam ? `System default: ${defaultTeam.name}` : undefined}
        error={s.errors['teamId']}
      >
        <NativeSelect
          value={chosenTeam}
          onChange={(e) => {
            setTeamId(e.target.value);
            setAssigneeId('');
          }}
          disabled={teams.isLoading}
        >
          <option value="">{teams.isLoading ? 'Loading teams…' : 'Choose a team'}</option>
          {teams.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} (Tier {t.tier})
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {!bulk && (
        <FormField
          name="assigneeId"
          label="Assignee"
          hint="Optional. Leave it to the team to put the ticket in the team queue. Numbers are open tickets."
          error={s.errors['assigneeId']}
        >
          <NativeSelect
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            disabled={!team}
          >
            <option value="">Anyone in the team</option>
            {team?.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.openCount}){m.isLead ? ' · Team Lead' : ''}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      )}
      <PriorityChoice
        value={priority}
        onChange={setPriority}
        error={s.errors['priority']}
        optional={bulk}
      />
    </Shell>
  );
}

/** W14b "Set priority…" for several tickets. */
export function BulkPriorityDialog({ open, onOpenChange, targets, onDone }: Base) {
  const s = useDialogState(targets, onDone);
  const [priority, setPriority] = useState<Priority | ''>('');
  return (
    <Shell
      title={`Set the priority of ${targets.length} tickets`}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={(e) => {
        e.preventDefault();
        if (!priority) return s.setErrors({ priority: 'Choose a priority.' });
        void s.run(
          () => Promise.resolve({ ok: true } as const),
          () => bulkSetPriority(items(targets), priority),
        );
      }}
      submitLabel="Set priority"
      busy={s.busy}
      error={s.error}
      changed={false}
      onReview={s.review}
    >
      <PriorityChoice value={priority} onChange={setPriority} error={s.errors['priority']} />
    </Shell>
  );
}

/** W13 Reclassify: change the category or the system; the team stays. */
export function ReclassifyDialog({ open, onOpenChange, targets, onDone }: Base) {
  const first = targets[0]!;
  const categories = useCategories();
  const systems = useSystems();
  const s = useDialogState(targets, onDone);
  const [categoryId, setCategoryId] = useState('');
  const [systemId, setSystemId] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!categoryId && !systemId)
      return s.setErrors({ categoryId: 'Change the category or the system.' });
    void s.run(
      () =>
        postAction(`/tickets/${first.referenceNumber}/actions/reclassify`, {
          expectedVersion: s.version,
          ...(categoryId && { categoryId: Number(categoryId) }),
          ...(systemId && { systemId: systemId === 'none' ? null : Number(systemId) }),
        }),
      () => Promise.resolve([]),
    );
  };

  return (
    <Shell
      title={`Change category or system · ${first.referenceNumber}`}
      description="The requester sees the new category and system. The ticket keeps its team."
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      submitLabel="Save changes"
      busy={s.busy}
      error={s.error}
      changed={s.changed}
      onReview={s.review}
    >
      <FormField name="categoryId" label="Category" error={s.errors['categoryId']}>
        <NativeSelect value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Keep the current category</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField name="systemId" label="System" error={s.errors['systemId']}>
        <NativeSelect value={systemId} onChange={(e) => setSystemId(e.target.value)}>
          <option value="">Keep the current system</option>
          <option value="none">Not sure (no system)</option>
          {systems.data?.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
    </Shell>
  );
}

const REASONS: Record<RejectionReason, string> = {
  DUPLICATE: 'Duplicate of another ticket',
  OUT_OF_SCOPE: 'Out of scope (not an ICT system or support matter)',
  INSUFFICIENT_INFORMATION: 'Not enough information',
  SPAM: 'Spam or test',
  OTHER: 'Other',
};

/** W14a Reject or mark duplicate, single or bulk. */
export function RejectDialog({ open, onOpenChange, targets, onDone }: Base) {
  const first = targets[0]!;
  const bulk = targets.length > 1;
  const s = useDialogState(targets, onDone);
  const [reason, setReason] = useState<RejectionReason | ''>('');
  const [original, setOriginal] = useState('');
  const [found, setFound] = useState<string>();
  const [note, setNote] = useState('');

  const lookUp = async (ref: string) => {
    setFound(undefined);
    const r = ref.trim().toUpperCase();
    if (!REFERENCE_PATTERN.test(r)) return;
    try {
      const t = (await http.get<TicketDetailRequester>(`/tickets/${r}`)).data;
      setFound(`✓ ${t.subject}`);
    } catch {
      setFound('No ticket you can see has this reference.');
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!reason) local['reason'] = 'Choose a reason.';
    if (reason === 'DUPLICATE' && !REFERENCE_PATTERN.test(original.trim().toUpperCase()))
      local['duplicateOfReference'] = 'Enter the reference of the original ticket.';
    if (reason === 'OTHER' && !note.trim())
      local['note'] = 'Tell the requester why (required for "Other").';
    s.setErrors(local);
    if (Object.keys(local).length) return;
    const body = {
      reason,
      ...(note.trim() && { note: note.trim() }),
      ...(reason === 'DUPLICATE' && { duplicateOfReference: original.trim() }),
    };
    void s.run(
      () =>
        postAction(`/tickets/${first.referenceNumber}/actions/reject`, {
          expectedVersion: s.version,
          ...body,
        }),
      () => bulkPost('/tickets/bulk/reject', { items: items(targets), ...body }),
    );
  };

  return (
    <Shell
      title={bulk ? `Reject ${targets.length} tickets?` : `Reject ${first.referenceNumber}?`}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      submitLabel={bulk ? 'Reject tickets' : 'Reject ticket'}
      danger
      busy={s.busy}
      error={s.error}
      changed={s.changed}
      onReview={s.review}
    >
      <fieldset id="field-reason" tabIndex={-1} className="space-y-2">
        <legend className="font-medium">
          Reason <span className="font-normal text-slate-600">(required)</span>
        </legend>
        {REJECTION_REASONS.map((r) => (
          <div key={r}>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="reason"
                checked={reason === r}
                onChange={() => setReason(r)}
                className="size-4 accent-navy-700"
              />
              {REASONS[r]}
            </label>
            {r === 'DUPLICATE' && reason === 'DUPLICATE' && (
              <div className="mt-2 ml-6">
                <FormField
                  name="duplicateOfReference"
                  label="Original ticket"
                  required
                  error={s.errors['duplicateOfReference']}
                >
                  <Input
                    value={original}
                    placeholder="ISP-2026-000123"
                    onChange={(e) => {
                      setOriginal(e.target.value);
                      void lookUp(e.target.value);
                    }}
                  />
                </FormField>
                {found && (
                  <p role="status" className="mt-1 text-sm text-slate-700">
                    {found}
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
        {s.errors['reason'] && <p className="text-danger-700">{s.errors['reason']}</p>}
      </fieldset>
      <FormField
        name="note"
        label="Note to the requester"
        hint={`Required for "Other"; optional otherwise. ${note.length}/1000`}
        error={s.errors['note']}
      >
        <Textarea
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FormField>
      <p className="flex gap-2 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm">
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning-700" />
        The requester is told the reason and sees your note. A rejected ticket cannot be reopened;
        they can submit a new one.
      </p>
    </Shell>
  );
}

/** W3 "Mark resolved": the summary is required and shown to the requester (FR-025). */
export function ResolveDialog({ open, onOpenChange, targets, onDone }: Base) {
  const first = targets[0]!;
  const s = useDialogState(targets, onDone);
  const [summary, setSummary] = useState('');
  return (
    <Shell
      title={`Mark ${first.referenceNumber} resolved`}
      description="The requester sees this summary and can confirm or reopen."
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={(e) => {
        e.preventDefault();
        if (summary.trim().length < 10)
          return s.setErrors({ resolutionSummary: 'Describe the fix in at least 10 characters.' });
        void s.run(
          () =>
            postAction(`/tickets/${first.referenceNumber}/actions/resolve`, {
              expectedVersion: s.version,
              resolutionSummary: summary.trim(),
            }),
          () => Promise.resolve([]),
        );
      }}
      submitLabel="Mark resolved"
      busy={s.busy}
      error={s.error}
      changed={s.changed}
      onReview={s.review}
    >
      <FormField
        name="resolutionSummary"
        label="What was done"
        required
        hint={`${summary.length}/5000`}
        error={s.errors['resolutionSummary']}
      >
        <Textarea
          rows={5}
          maxLength={5000}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
        />
      </FormField>
    </Shell>
  );
}

/** W13 Reassign: a new team and/or assignee, with a reason. */
export function ReassignDialog({ open, onOpenChange, targets, onDone }: Base) {
  const first = targets[0]!;
  const teams = useAssignable(first.referenceNumber);
  const s = useDialogState(targets, onDone);
  const [teamId, setTeamId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [reason, setReason] = useState('');
  const team = teams.data?.find((t) => String(t.id) === teamId);

  return (
    <Shell
      title={`Reassign ${first.referenceNumber}`}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={(e) => {
        e.preventDefault();
        const local: Record<string, string> = {};
        if (!teamId && !assigneeId) local['teamId'] = 'Choose a new team or assignee.';
        if (!reason.trim()) local['reason'] = 'Give a reason.';
        s.setErrors(local);
        if (Object.keys(local).length) return;
        void s.run(
          () =>
            postAction(`/tickets/${first.referenceNumber}/actions/reassign`, {
              expectedVersion: s.version,
              ...(teamId && { teamId: Number(teamId) }),
              ...(assigneeId && { assigneeId: assigneeId === 'none' ? null : assigneeId }),
              reason: reason.trim(),
            }),
          () => Promise.resolve([]),
        );
      }}
      submitLabel="Reassign"
      busy={s.busy}
      error={s.error}
      changed={s.changed}
      onReview={s.review}
    >
      <FormField name="teamId" label="Team" error={s.errors['teamId']}>
        <NativeSelect
          value={teamId}
          onChange={(e) => {
            setTeamId(e.target.value);
            setAssigneeId('');
          }}
        >
          <option value="">Keep the current team</option>
          {teams.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} (Tier {t.tier})
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField
        name="assigneeId"
        label="Assignee"
        hint="Numbers are open tickets."
        error={s.errors['assigneeId']}
      >
        <NativeSelect value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
          <option value="">{teamId ? 'Anyone in the team' : 'Keep the current assignee'}</option>
          {!teamId && <option value="none">Nobody (back to the team queue)</option>}
          {(team ?? teams.data?.find((t) => t.members.length))?.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.openCount}){m.isLead ? ' · Team Lead' : ''}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField
        name="reason"
        label="Reason"
        required
        hint={`${reason.length}/1000`}
        error={s.errors['reason']}
      >
        <Input value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </Shell>
  );
}

/** W13 Escalate: at least one of a higher priority, a higher-tier team or the Team Lead. */
export function EscalateDialog({ open, onOpenChange, targets, onDone }: Base) {
  const first = targets[0]!;
  const teams = useAssignable(first.referenceNumber);
  const s = useDialogState(targets, onDone);
  const current = first.priority ? PRIORITIES.indexOf(first.priority) : -1;
  const higher = PRIORITIES.filter((_, i) => i > current);
  const [priority, setPriority] = useState<Priority | ''>('');
  const [teamId, setTeamId] = useState('');
  const [toLead, setToLead] = useState(false);
  const [reason, setReason] = useState('');

  return (
    <Shell
      title={`Escalate ${first.referenceNumber}`}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={(e) => {
        e.preventDefault();
        const local: Record<string, string> = {};
        if (!priority && !teamId && !toLead) local['priority'] = 'Choose at least one.';
        if (!reason.trim()) local['reason'] = 'Give a reason.';
        s.setErrors(local);
        if (Object.keys(local).length) return;
        void s.run(
          () =>
            postAction(`/tickets/${first.referenceNumber}/actions/escalate`, {
              expectedVersion: s.version,
              reason: reason.trim(),
              ...(priority && { priority }),
              ...(teamId && { teamId: Number(teamId) }),
              ...(toLead && { toLead: true }),
            }),
          () => Promise.resolve([]),
        );
      }}
      submitLabel="Escalate"
      busy={s.busy}
      error={s.error}
      changed={s.changed}
      onReview={s.review}
    >
      <fieldset id="field-priority" tabIndex={-1} className="space-y-3">
        <legend className="font-medium">Choose at least one</legend>
        <FormField name="escalatePriority" label="Raise priority to">
          <NativeSelect
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority | '')}
          >
            <option value="">Keep the priority</option>
            {higher.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_META[p].label}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField name="escalateTeam" label="Move to a higher tier">
          <NativeSelect value={teamId} onChange={(e) => setTeamId(e.target.value)}>
            <option value="">Keep the team</option>
            {teams.data
              ?.filter((t) => t.tier > 1)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} (Tier {t.tier})
                </option>
              ))}
          </NativeSelect>
        </FormField>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={toLead}
            onChange={(e) => setToLead(e.target.checked)}
            className="size-4 accent-navy-700"
          />
          Ask the Team Lead to take over
        </label>
        {s.errors['priority'] && <p className="text-danger-700">{s.errors['priority']}</p>}
      </fieldset>
      <FormField name="reason" label="Reason" required error={s.errors['reason']}>
        <Input value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </Shell>
  );
}

/** Redaction (FR-034, R-18): what to remove, and why. Cannot be undone. */
export function RedactDialog({
  open,
  onOpenChange,
  targets,
  onDone,
  what,
}: Base & {
  what: { target: 'description' | 'message' | 'attachment'; id?: string; label: string };
}) {
  const first = targets[0]!;
  const s = useDialogState(targets, onDone);
  const [reason, setReason] = useState('');
  return (
    <Shell
      title={`Remove ${what.label}?`}
      description="The content is replaced with a note that support removed it. This cannot be undone. The history records that it was removed and why, not what it said."
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={(e) => {
        e.preventDefault();
        if (!reason.trim()) return s.setErrors({ reason: 'Give a reason.' });
        void s.run(
          () =>
            postAction(`/tickets/${first.referenceNumber}/redactions`, {
              target: what.target,
              ...(what.id && { targetId: what.id }),
              reason: reason.trim(),
            }),
          () => Promise.resolve([]),
        );
      }}
      submitLabel="Remove content"
      danger
      busy={s.busy}
      error={s.error}
      changed={false}
      onReview={s.review}
    >
      <FormField name="reason" label="Reason" required error={s.errors['reason']}>
        <Input
          value={reason}
          maxLength={1000}
          placeholder="Contains a password"
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
    </Shell>
  );
}
