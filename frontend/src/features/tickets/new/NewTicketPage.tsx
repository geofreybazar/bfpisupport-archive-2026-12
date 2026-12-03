import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { createTicketInput, type TicketCreated } from '@isupport/shared';
import { Info, TriangleAlert } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Combobox } from '@/components/common/Combobox';
import { DataView } from '@/components/common/DataView';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { FileUpload } from '@/components/common/FileUpload';
import { FormField } from '@/components/common/FormField';
import { PageHeader } from '@/components/common/PageHeader';
import { cn } from '@/lib/utils';
import { http } from '@/service/http';
import { errorsFrom, toSummary } from '@/features/auth/pages/form-errors';
import { useCategories, useSystems, type CategoryOption } from '../api';

const DEFAULT_PROMPT =
  'Helpful details: What were you doing? What happened? What did you expect? When did it start?';

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={`section-${n}`}
      className="space-y-5 rounded-lg border border-slate-200 bg-white p-5"
    >
      <h2 id={`section-${n}`} className="flex items-center gap-2 text-lg font-semibold">
        <span
          aria-hidden
          className="flex size-6 items-center justify-center rounded-full bg-navy-700 text-sm text-white"
        >
          {n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** W1 New ticket (S03): one page, three sections (FR-001–FR-006). */
export function NewTicketPage() {
  const categories = useCategories();
  return (
    <>
      <PageHeader
        title="New ticket"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'New ticket' }]}
      />
      <p className="mb-6 max-w-3xl text-slate-700">
        Tell us what's wrong or what you'd like improved. Fields marked (required) must be filled
        in.
      </p>
      <DataView
        label="the form"
        isLoading={categories.isLoading}
        error={categories.error}
        data={categories.data}
        onRetry={() => void categories.refetch()}
      >
        {(cats) => <TicketForm categories={cats} />}
      </DataView>
    </>
  );
}

function TicketForm({ categories }: { categories: CategoryOption[] }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const systems = useSystems();
  // "Create related ticket" from a closed ticket (US4 scenario 4).
  const relatedTo = useSearchParams()[0].get('relatedTo') ?? undefined;
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [systemId, setSystemId] = useState<number | null>(null);
  const [notSure, setNotSure] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<{ ids: string[]; busy: boolean }>({ ids: [], busy: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  // One key per form: a retry after a dropped connection returns the same ticket (no duplicates).
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const category = categories.find((c) => c.id === categoryId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setAttempt((a) => a + 1);
    const body = {
      categoryId: categoryId ?? 0,
      systemId: notSure ? null : systemId,
      subject,
      description,
      attachmentIds: files.ids,
      ...(relatedTo && { relatedToReference: relatedTo }),
    };
    const local: Record<string, string> = {};
    if (!categoryId) local['categoryId'] = 'Choose the type of concern.';
    if (!notSure && !systemId)
      local['systemId'] = 'Choose the affected system, or tick "I\'m not sure which system".';
    const parsed = createTicketInput.safeParse(body);
    if (!parsed.success)
      for (const i of parsed.error.issues) local[String(i.path[0])] ??= i.message;
    if (files.busy) local['attachments'] = 'Wait for your files to finish uploading.';
    setErrors(local);
    if (Object.keys(local).length || !parsed.success) return;

    setBusy(true);
    try {
      const { data } = await http.post<TicketCreated>('/tickets', parsed.data, {
        headers: { 'Idempotency-Key': idempotencyKey },
      });
      await qc.invalidateQueries({ queryKey: ['tickets'] });
      void navigate(`/tickets/new/submitted/${data.referenceNumber}`, { replace: true });
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'We could not submit your ticket. Try again.');
      setErrors(
        page
          ? { submit: page }
          : Object.fromEntries(
              Object.entries(fields).map(([k, v]) => [
                k === 'attachmentIds' ? 'attachments' : k,
                v,
              ]),
            ),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="max-w-3xl space-y-6 pb-24 md:pb-0">
      <ErrorSummary errors={toSummary(errors)} focusKey={attempt} />
      {relatedTo && (
        <p role="note" className="rounded-md border border-slate-200 bg-slate-50 p-3">
          This ticket follows up <span className="font-mono">{relatedTo}</span>. Support will see
          the earlier ticket.
        </p>
      )}

      <Section n={1} title="What is this about?">
        <fieldset aria-describedby={errors['categoryId'] ? 'category-error' : undefined}>
          <legend className="mb-2 font-medium">
            Type of concern <span className="font-normal text-slate-600">(required)</span>
          </legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((c, i) => (
              <label
                key={c.id}
                className={cn(
                  'flex cursor-pointer gap-2 rounded-lg border border-slate-300 p-3 hover:bg-slate-50 has-[:checked]:border-navy-700 has-[:checked]:bg-navy-50 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50',
                  errors['categoryId'] && 'border-danger-700',
                )}
              >
                <input
                  type="radio"
                  name="categoryId"
                  // The first card is the error summary's link target.
                  id={i === 0 ? 'field-categoryId' : undefined}
                  value={c.id}
                  checked={categoryId === c.id}
                  onChange={() => setCategoryId(c.id)}
                  className="mt-1 size-4 shrink-0 accent-navy-700"
                />
                <span>
                  <span className="block font-medium">{c.name}</span>
                  {c.description && (
                    <span className="block text-sm text-slate-600">{c.description}</span>
                  )}
                </span>
              </label>
            ))}
          </div>
          {errors['categoryId'] && (
            <p id="category-error" className="mt-2 text-danger-700">
              {errors['categoryId']}
            </p>
          )}
        </fieldset>
        {category?.isComplaint && (
          <p role="note" className="flex gap-2 rounded-md bg-slate-100 p-3 text-slate-700">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            Complaints are about ICT systems and support only. For personnel concerns, use your
            office's grievance channel.
          </p>
        )}
        <div className="space-y-2">
          <FormField
            name="systemId"
            label="Affected system"
            required={!notSure}
            error={errors['systemId']}
          >
            <Combobox
              options={(systems.data ?? []).map((s) => ({
                value: s.id,
                label: s.name,
                description: s.description || undefined,
              }))}
              value={notSure ? null : systemId}
              onChange={setSystemId}
              disabled={notSure || systems.isLoading}
              placeholder={
                systems.isLoading ? 'Loading systems…' : 'Search: FIIS, Payroll, e-Leave…'
              }
              empty="No system matches. Tick “I'm not sure” below."
            />
          </FormField>
          <label className="flex items-center gap-2">
            <Checkbox checked={notSure} onCheckedChange={setNotSure} />
            I'm not sure which system
          </label>
        </div>
      </Section>

      <Section n={2} title="Describe it">
        <FormField
          name="subject"
          label="Subject"
          required
          hint={`${subject.trim().length}/120`}
          error={errors['subject']}
        >
          <Input value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} />
        </FormField>
        <FormField
          name="description"
          label="Description"
          required
          hint={category?.descriptionPrompt || DEFAULT_PROMPT}
          error={errors['description']}
        >
          <Textarea
            rows={7}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
      </Section>

      <Section n={3} title="Attachments (optional)">
        <p className="flex gap-2 rounded-md border border-warning-200 bg-warning-50 p-3">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning-700" />
          Do not include passwords. Blur or crop personal information in screenshots where possible.
        </p>
        <FileUpload
          error={errors['attachments']}
          onChange={(ids, uploading) => setFiles({ ids, busy: uploading })}
        />
      </Section>

      <p className="text-slate-700">
        By submitting you agree to the iSUPPORT{' '}
        <Link to="/help" className="text-navy-700 underline">
          privacy notice
        </Link>
        .
      </p>
      <div className="fixed inset-x-0 bottom-[var(--bottom-bar,0px)] z-30 flex gap-3 border-t border-slate-200 bg-white p-3 md:static md:justify-end md:border-0 md:bg-transparent md:p-0">
        <Link
          to="/"
          className={cn(buttonVariants({ variant: 'secondary' }), 'hidden md:inline-flex')}
        >
          Cancel
        </Link>
        <Button type="submit" size="lg" className="w-full md:w-auto" disabled={busy}>
          {busy ? 'Submitting…' : 'Submit ticket'}
        </Button>
      </div>
    </form>
  );
}
