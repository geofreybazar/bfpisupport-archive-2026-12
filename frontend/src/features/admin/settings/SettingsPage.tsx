import { useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PRIORITIES,
  SETTING_KEYS,
  SETTING_SCHEMAS,
  type Settings,
  type SettingKey,
} from '@isupport/shared';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DataView } from '@/components/common/DataView';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { http } from '@/service/http';
import { errorsFrom } from '@/features/auth/pages/form-errors';
import { FormErrors, History, SaveBar } from '../common';

type NumberKey = {
  [K in SettingKey]: Settings[K] extends number ? K : never;
}[SettingKey];

const MB = 1024 * 1024;
const KINDS: [label: string, kinds: Settings['attachment.allowedKinds']][] = [
  ['PNG', ['png']],
  ['JPEG', ['jpeg']],
  ['WebP', ['webp']],
  ['PDF', ['pdf']],
  ['Word', ['docx']],
  ['Excel', ['xlsx']],
  ['PowerPoint', ['pptx']],
  ['TXT/LOG', ['txt', 'log']],
];
const LABELS: Partial<Record<SettingKey, string>> = {
  'ticket.autoCloseResolvedDays': 'Close resolved tickets after',
  'ticket.autoClosePendingDays': 'Close tickets waiting for the requester after',
  'ticket.pendingReminderDaysBefore': 'Send a reminder this many days before',
  'ticket.reopenWindowDays': 'Requesters can reopen within',
  'ticket.submissionRateLimitPerHour': 'Ticket submissions per person',
  'attachment.maxBytes': 'Maximum file size',
  'attachment.maxPerMessage': 'Files per message',
  'attachment.maxPerTicket': 'Files per ticket',
  'security.lockoutThreshold': 'Lock an account after',
  'security.lockoutMinutes': 'For',
};

/** "Enter a number from 1 to 365", from the key's own schema (W12). */
function rangeMessage(key: NumberKey) {
  const s = SETTING_SCHEMAS[key];
  const scale = key === 'attachment.maxBytes' ? MB : 1;
  return `Enter a whole number from ${Math.max(1, Math.ceil((s.minValue ?? 0) / scale))} to ${(s.maxValue ?? 0) / scale}.`;
}

/** W12 settings (S13, FR-035): sections, sticky save bar, per-key validation and history. */
export function SettingsPage() {
  const q = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: async () => (await http.get<Settings>('/admin/settings')).data,
  });
  return (
    <>
      <PageHeader
        title="Settings"
        breadcrumbs={[{ label: 'Administration' }, { label: 'Settings' }]}
      />
      <DataView
        label="settings"
        isLoading={q.isLoading}
        error={q.error}
        data={q.data}
        onRetry={() => void q.refetch()}
      >
        {(s) => <SettingsForm initial={s} />}
      </DataView>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
      <legend className="px-1 text-lg font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

function SettingsForm({ initial }: { initial: Settings }) {
  const qc = useQueryClient();
  const [base, setBase] = useState(initial);
  const [s, setS] = useState(initial);
  // Number inputs keep the typed text so a blank or invalid entry can be reported, not coerced.
  const [text, setText] = useState<Partial<Record<NumberKey, string>>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmMfa, setConfirmMfa] = useState(false);
  const [historyKey, setHistoryKey] = useState<SettingKey>(SETTING_KEYS[0]!);

  const set = <K extends SettingKey>(k: K, v: Settings[K]) => {
    setSaved(false);
    setS((p) => ({ ...p, [k]: v }));
  };

  const num = (k: NumberKey, suffix: string) => {
    const scale = k === 'attachment.maxBytes' ? MB : 1;
    const id = `field-${k}`;
    const err = errors[k];
    return (
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="min-w-72">
          {LABELS[k]}
        </label>
        <Input
          id={id}
          inputMode="numeric"
          className="w-24"
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? `${id}-error` : undefined}
          value={text[k] ?? String(s[k] / scale)}
          onChange={(e) => {
            setText((t) => ({ ...t, [k]: e.target.value }));
            const n = Number(e.target.value);
            if (e.target.value.trim() !== '' && Number.isFinite(n)) set(k, Math.round(n * scale));
            else setSaved(false);
          }}
        />
        <span>{suffix}</span>
        {err && (
          <p id={`${id}-error`} className="basis-full text-danger-700">
            {err}
          </p>
        )}
      </div>
    );
  };

  const changed = SETTING_KEYS.filter((k) => JSON.stringify(s[k]) !== JSON.stringify(base[k]));
  const dirty = changed.length > 0 || Object.keys(text).length > 0;

  const validate = () => {
    const local: Record<string, string> = {};
    for (const k of SETTING_KEYS) {
      const t = text[k as NumberKey];
      const bad = t !== undefined && (t.trim() === '' || !Number.isFinite(Number(t)));
      if (bad || !SETTING_SCHEMAS[k].safeParse(s[k]).success) {
        local[k] =
          k === 'attachment.allowedKinds'
            ? 'Allow at least one file type.'
            : k === 'priority.definitions'
              ? 'Each priority needs a definition of up to 500 characters.'
              : rangeMessage(k as NumberKey);
      }
    }
    return local;
  };

  const save = async () => {
    setConfirmMfa(false);
    setSaving(true);
    try {
      // One PATCH per changed key: each is validated and audited on its own (FR-035, FR-060).
      for (const k of changed) await http.patch(`/admin/settings/${k}`, { value: s[k] });
      await qc.invalidateQueries({ queryKey: ['admin', 'settings'] });
      await qc.invalidateQueries({ queryKey: ['admin', 'audit', 'settings'] });
      setBase(s);
      setText({});
      setErrors({});
      setSaved(true);
    } catch (err) {
      const { page } = errorsFrom(err, 'We could not save the settings. Try again.');
      setErrors({ form: page ?? 'Some settings need attention.' });
    } finally {
      setSaving(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setAttempt((a) => a + 1);
    const local = validate();
    setErrors(local);
    if (Object.keys(local).length) return;
    if (base['security.mfaRequiredForAdmins'] && !s['security.mfaRequiredForAdmins'])
      setConfirmMfa(true);
    else void save();
  };

  const allowed = new Set(s['attachment.allowedKinds']);

  return (
    <>
      <form id="settings-form" noValidate onSubmit={submit} className="space-y-6">
        <FormErrors errors={errors} attempt={attempt} />
        <Section title="Ticket lifecycle">
          {num('ticket.autoCloseResolvedDays', 'days')}
          {num('ticket.autoClosePendingDays', 'days')}
          {num('ticket.pendingReminderDaysBefore', 'days')}
          {num('ticket.reopenWindowDays', 'days of resolution')}
          {num('ticket.submissionRateLimitPerHour', 'per hour')}
        </Section>
        <Section title="Attachments">
          {num('attachment.maxBytes', 'MB')}
          {num('attachment.maxPerMessage', 'files')}
          {num('attachment.maxPerTicket', 'files')}
          <fieldset id="field-attachment.allowedKinds" tabIndex={-1} className="space-y-2">
            <legend className="font-medium">Allowed types</legend>
            <div className="flex flex-wrap gap-4">
              {KINDS.map(([label, kinds]) => (
                <label key={label} className="flex items-center gap-2">
                  <Checkbox
                    checked={kinds.every((k) => allowed.has(k))}
                    onCheckedChange={(on) =>
                      set(
                        'attachment.allowedKinds',
                        on
                          ? [...new Set([...allowed, ...kinds])]
                          : [...allowed].filter((k) => !kinds.includes(k)),
                      )
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            {errors['attachment.allowedKinds'] && (
              <p className="text-danger-700">{errors['attachment.allowedKinds']}</p>
            )}
          </fieldset>
        </Section>
        <Section title="Sign-in security">
          {num('security.lockoutThreshold', 'failed attempts')}
          {num('security.lockoutMinutes', 'minutes')}
          <label className="flex items-center gap-2">
            <Checkbox
              checked={s['security.mfaRequiredForAdmins']}
              onCheckedChange={(v) => set('security.mfaRequiredForAdmins', v)}
            />
            Require two-step verification for administrators
          </label>
        </Section>
        <Section title="Priority definitions">
          <div id="field-priority.definitions" tabIndex={-1} className="space-y-3">
            {PRIORITIES.map((p) => (
              <div key={p} className="space-y-1">
                <label htmlFor={`priority-${p}`} className="font-medium">
                  {p[0] + p.slice(1).toLowerCase()}
                </label>
                <Textarea
                  id={`priority-${p}`}
                  rows={2}
                  value={s['priority.definitions'][p]}
                  onChange={(e) =>
                    set('priority.definitions', {
                      ...s['priority.definitions'],
                      [p]: e.target.value,
                    })
                  }
                />
              </div>
            ))}
            {errors['priority.definitions'] && (
              <p className="text-danger-700">{errors['priority.definitions']}</p>
            )}
          </div>
        </Section>
        <p className="text-slate-600">SLA targets and holidays (P2) are added here later.</p>
        {saved && (
          <p role="status" className="text-success-700">
            Settings saved.
          </p>
        )}
      </form>
      <div className="mt-6 space-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor="history-key">History for</label>
          <NativeSelect
            id="history-key"
            value={historyKey}
            onChange={(e) => setHistoryKey(e.target.value as SettingKey)}
            className="w-auto"
          >
            {SETTING_KEYS.map((k) => (
              <option key={k} value={k}>
                {LABELS[k] ?? k}
              </option>
            ))}
          </NativeSelect>
        </div>
        <History key={historyKey} resource="settings" id={historyKey} />
      </div>
      <SaveBar
        dirty={dirty}
        saving={saving}
        onDiscard={() => {
          setS(base);
          setText({});
          setErrors({});
        }}
        form="settings-form"
      />
      <AlertDialog open={confirmMfa} onOpenChange={setConfirmMfa}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop requiring two-step verification?</AlertDialogTitle>
            <AlertDialogDescription>
              Administrators will be able to sign in with a password only. Accounts that already use
              two-step verification keep it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void save()}>
              Stop requiring it
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
