import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AUDIT_ACTION_LABELS, AUDIT_ACTIONS, formatManila, type Page } from '@isupport/shared';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { DataView } from '@/components/common/DataView';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { FormField } from '@/components/common/FormField';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { cn } from '@/lib/utils';
import { http } from '@/service/http';
import { toSummary } from '@/features/auth/pages/form-errors';
import { diffRows, manilaDate, rangeProblem, TARGET_TYPES, type AuditItem } from './api';

type Filters = Record<'from' | 'to' | 'action' | 'actor' | 'targetType' | 'targetId', string>;

const who = (i: AuditItem) =>
  i.actor
    ? `${i.actor.name} · ${i.actor.office}`
    : i.actorEmailHash
      ? `(unknown · ${i.actorEmailHash})`
      : 'iSUPPORT (system)';
const target = (i: AuditItem) =>
  `${TARGET_TYPES[i.targetType] ?? i.targetType} ${i.targetLabel ?? (i.targetId.length > 20 ? `${i.targetId.slice(0, 8)}…` : i.targetId)}`;

/** W16 audit log (S14, FR-060, US7): required date range, filters, read-only detail drawer. */
export function AuditLogPage() {
  const [params, setParams] = useSearchParams();
  const applied: Filters = {
    from: params.get('from') ?? manilaDate(30),
    to: params.get('to') ?? manilaDate(0),
    action: params.get('action') ?? '',
    actor: params.get('actor') ?? '',
    targetType: params.get('targetType') ?? '',
    targetId: params.get('targetId') ?? '',
  };
  const page = Number(params.get('page') ?? 1);
  const [form, setForm] = useState<Filters>(applied);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<AuditItem | null>(null);

  const query = useQuery({
    queryKey: ['audit', applied, page],
    queryFn: async () =>
      (
        await http.get<Page<AuditItem>>('/audit', {
          params: { ...Object.fromEntries(Object.entries(applied).filter(([, v]) => v)), page },
        })
      ).data,
    placeholderData: keepPreviousData,
  });

  const go = (next: Partial<Filters> & { page?: string }) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      for (const [k, v] of Object.entries(next)) {
        if (v) n.set(k, v);
        else n.delete(k);
      }
      return n;
    });

  const apply = (e: FormEvent) => {
    e.preventDefault();
    setAttempt((a) => a + 1);
    const local = rangeProblem(form.from, form.to);
    setErrors(local);
    if (!Object.keys(local).length) go({ ...form, page: '' });
  };
  const set = (k: keyof Filters) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <>
      <PageHeader
        title="Audit log"
        breadcrumbs={[{ label: 'Administration' }, { label: 'Audit log' }]}
      />
      <form
        noValidate
        onSubmit={apply}
        aria-label="Filters"
        className="mb-4 space-y-4 rounded-lg border border-slate-200 bg-white p-4"
      >
        <ErrorSummary errors={toSummary(errors)} focusKey={attempt} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FormField name="from" label="From" required error={errors['from']}>
            <Input type="date" value={form.from} onChange={set('from')} />
          </FormField>
          <FormField name="to" label="To" required hint="Up to 366 days" error={errors['to']}>
            <Input type="date" value={form.to} onChange={set('to')} />
          </FormField>
          <FormField name="action" label="Action">
            <NativeSelect value={form.action} onChange={set('action')}>
              <option value="">Any action</option>
              {AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {AUDIT_ACTION_LABELS[a]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField name="actor" label="Person" hint="Name or email">
            <Input value={form.actor} onChange={set('actor')} />
          </FormField>
          <FormField name="targetType" label="Target">
            <NativeSelect value={form.targetType} onChange={set('targetType')}>
              <option value="">Any</option>
              {Object.entries(TARGET_TYPES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField name="targetId" label="Target ID or reference">
            <Input value={form.targetId} onChange={set('targetId')} placeholder="ISP-2026-000123" />
          </FormField>
        </div>
        <div className="flex gap-2">
          <Button type="submit">Apply</Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const fresh = {
                from: manilaDate(30),
                to: manilaDate(0),
                action: '',
                actor: '',
                targetType: '',
                targetId: '',
              };
              setForm(fresh);
              setErrors({});
              setParams(new URLSearchParams());
            }}
          >
            Reset
          </Button>
        </div>
      </form>

      <DataView
        label="the audit log"
        isLoading={query.isLoading}
        error={query.error}
        data={query.data}
        onRetry={() => void query.refetch()}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState icon={ShieldCheck} title="No audit entries match these filters." />}
      >
        {(d) => (
          <>
            <div className="hidden overflow-x-auto rounded-lg border border-slate-200 bg-white md:block">
              <table className="w-full text-left">
                <caption className="sr-only">Audit entries, page {d.page}</caption>
                <thead className="border-b border-slate-200 bg-slate-50 text-sm text-slate-700">
                  <tr>
                    <th scope="col" className="p-3">
                      When (PHT)
                    </th>
                    <th scope="col" className="p-3">
                      Who
                    </th>
                    <th scope="col" className="p-3">
                      Action
                    </th>
                    <th scope="col" className="p-3">
                      Target
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((i) => (
                    <tr
                      key={i.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                    >
                      <td className="p-3 text-sm whitespace-nowrap">
                        {formatManila(new Date(i.occurredAt))}
                      </td>
                      <td className="p-3 text-sm">{who(i)}</td>
                      <td className="p-3">{AUDIT_ACTION_LABELS[i.action] ?? i.action}</td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => setOpen(i)}
                          className="text-left text-navy-700 hover:underline"
                          aria-label={`Details: ${AUDIT_ACTION_LABELS[i.action]}, ${target(i)}`}
                        >
                          {target(i)} ▸
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul aria-label="Audit entries" className="space-y-2 md:hidden">
              {d.items.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => setOpen(i)}
                    className="w-full rounded-lg border border-slate-200 bg-white p-3 text-left"
                  >
                    <span className="block font-medium">
                      {AUDIT_ACTION_LABELS[i.action] ?? i.action}
                    </span>
                    <span className="block text-sm text-slate-600">
                      {formatManila(new Date(i.occurredAt))}
                    </span>
                    <span className="block text-sm">{who(i)}</span>
                    <span className="block text-sm text-slate-700">{target(i)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <nav aria-label="Pagination" className="mt-4 flex items-center justify-between">
              <p className="text-slate-600">
                Showing {(d.page - 1) * d.pageSize + 1}–{Math.min(d.page * d.pageSize, d.total)} of{' '}
                {d.total.toLocaleString('en-PH')}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={d.page <= 1}
                  onClick={() => go({ page: String(d.page - 1) })}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={d.page * d.pageSize >= d.total}
                  onClick={() => go({ page: String(d.page + 1) })}
                >
                  Next
                </Button>
              </div>
            </nav>
          </>
        )}
      </DataView>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{AUDIT_ACTION_LABELS[open.action] ?? open.action}</SheetTitle>
              </SheetHeader>
              <dl className="grid grid-cols-[6rem_1fr] gap-2 px-4">
                <dt className="text-slate-600">When</dt>
                <dd>{formatManila(new Date(open.occurredAt))} PHT</dd>
                <dt className="text-slate-600">Who</dt>
                <dd>{open.actor ? `${open.actor.name} (${open.actor.email})` : who(open)}</dd>
                <dt className="text-slate-600">Target</dt>
                <dd className="break-all">
                  {TARGET_TYPES[open.targetType] ?? open.targetType} ·{' '}
                  {open.targetLabel ?? open.targetId}
                </dd>
                <dt className="text-slate-600">From IP</dt>
                <dd>{open.ipAddress ?? '—'}</dd>
                <dt className="text-slate-600">Request ID</dt>
                <dd className="font-mono text-xs break-all">{open.requestId}</dd>
              </dl>
              <div className="px-4">
                {open.before || open.after ? (
                  <table className="w-full rounded-lg border border-slate-200 text-left text-sm">
                    <caption className="sr-only">Changes</caption>
                    <thead className="bg-slate-50">
                      <tr>
                        <th scope="col" className="p-2">
                          Field
                        </th>
                        <th scope="col" className="p-2">
                          Before
                        </th>
                        <th scope="col" className="p-2">
                          After
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {diffRows(open.before, open.after).map((r) => (
                        <tr
                          key={r.field}
                          className={cn('border-t border-slate-100', r.changed && 'bg-warning-50')}
                        >
                          <th scope="row" className="p-2 font-medium">
                            {r.field}
                          </th>
                          <td className="p-2 break-all">{r.before}</td>
                          <td className="p-2 break-all">{r.after}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-slate-600">No field changes are recorded for this action.</p>
                )}
                <p className="mt-3 text-sm text-slate-600">
                  Only allow-listed fields are recorded; ticket text and removed content are never
                  in the audit log.
                </p>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
