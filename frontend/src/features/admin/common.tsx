import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DataView } from '@/components/common/DataView';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { toSummary } from '@/features/auth/pages/form-errors';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Time } from '@/components/common/Time';
import { http } from '@/service/http';
import { depth, type Office } from './api';

/** Office options indented by depth, for a NativeSelect. Inactive offices are left out. */
export function OfficeOptions({ offices }: { offices: Office[] }) {
  return offices
    .filter((o) => o.isActive)
    .map((o) => (
      <option key={o.id} value={o.id}>
        {'\u00a0\u00a0'.repeat(depth(o, offices))}
        {o.name} ({o.code})
      </option>
    ));
}

interface AuditEntry {
  id: string;
  occurredAt: string;
  actorId: string | null;
  action: string;
}

/** "▸ History" at the bottom of each admin detail page (IA §4.4, FR-060). Loads when opened. */
export function History({ resource, id }: { resource: string; id: string | number }) {
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ['admin', 'audit', resource, String(id)],
    queryFn: async () => (await http.get<AuditEntry[]>(`/admin/${resource}/${id}/audit`)).data,
    enabled: open,
  });
  return (
    <details
      className="rounded-lg border border-slate-200 bg-white p-4"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">History</summary>
      {q.isLoading && <p className="mt-2 text-slate-600">Loading…</p>}
      {q.error && <p className="mt-2 text-danger-700">We could not load the history.</p>}
      {q.data?.length === 0 && <p className="mt-2 text-slate-600">No changes recorded yet.</p>}
      <ol className="mt-2 space-y-1">
        {q.data?.map((e) => (
          <li key={e.id} className="flex flex-wrap gap-x-3 text-slate-700">
            <Time value={e.occurredAt} />
            <span className="font-mono text-xs">{e.action}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

/** W11/W12 sticky save bar, shown only while there are unsaved changes. */
export function SaveBar({
  dirty,
  saving,
  onDiscard,
  form,
}: {
  dirty: boolean;
  saving: boolean;
  onDiscard: () => void;
  /** The id of the form the Save button submits. */
  form: string;
}) {
  if (!dirty) return null;
  return (
    <div
      role="region"
      aria-label="Unsaved changes"
      className="sticky bottom-0 z-10 mt-6 flex items-center justify-end gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-md"
    >
      <span className="mr-auto text-slate-700">Unsaved changes</span>
      <Button type="button" variant="secondary" onClick={onDiscard} disabled={saving}>
        Discard
      </Button>
      <Button type="submit" form={form} disabled={saving}>
        {saving ? 'Saving…' : 'Save'}
      </Button>
    </div>
  );
}

interface Column<T> {
  label: string;
  cell: (row: T) => ReactNode;
}

/** W11 list half of list → detail: search, status filter, table; lists are small, so filtered here. */
export function CatalogList<T extends { id: number; name: string; isActive: boolean }>({
  title,
  noun,
  path,
  queryKey,
  url,
  columns,
}: {
  title: string;
  noun: string;
  path: string;
  queryKey: string;
  url: string;
  columns: Column<T>[];
}) {
  const q = useQuery({
    queryKey: ['admin', queryKey],
    queryFn: async () => (await http.get<T[]>(url)).data,
  });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('active');
  const rows = (q.data ?? []).filter(
    (r) =>
      r.name.toLowerCase().includes(search.trim().toLowerCase()) &&
      (status === 'all' || r.isActive === (status === 'active')),
  );

  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[{ label: 'Administration' }, { label: title }]}
        actions={
          <Link to={`${path}/new`} className={buttonVariants()}>
            <Plus aria-hidden /> Add {noun}
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          type="search"
          aria-label="Search by name"
          placeholder="Search by name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <NativeSelect
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className="w-40"
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </NativeSelect>
      </div>
      <DataView
        label={title.toLowerCase()}
        isLoading={q.isLoading}
        error={q.error}
        data={q.data}
        onRetry={() => void q.refetch()}
      >
        {() =>
          rows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-slate-600">
              No {title.toLowerCase()} match.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <tr>
                    <th scope="col" className="p-3">
                      Name
                    </th>
                    {columns.map((c) => (
                      <th key={c.label} scope="col" className="p-3">
                        {c.label}
                      </th>
                    ))}
                    <th scope="col" className="p-3">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100 last:border-0">
                      <td className="p-3">
                        <Link
                          to={`${path}/${r.id}`}
                          className="font-medium text-navy-700 hover:underline"
                        >
                          {r.name}
                        </Link>
                      </td>
                      {columns.map((c) => (
                        <td key={c.label} className="p-3">
                          {c.cell(r)}
                        </td>
                      ))}
                      <td className="p-3">{r.isActive ? '● Active' : '○ Inactive'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </DataView>
    </>
  );
}

/** Field errors plus the page-level error summary for an admin form. */
export function FormErrors({
  errors,
  attempt,
}: {
  errors: Record<string, string>;
  attempt: number;
}) {
  return <ErrorSummary errors={toSummary(errors)} focusKey={attempt} />;
}
