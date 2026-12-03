import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ROLE_LABELS } from '@isupport/shared';
import { Plus, Upload, Users } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { DataView } from '@/components/common/DataView';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { http } from '@/service/http';
import { fullName, type UserPage } from './api';

const PAGE_SIZE = 25;

/** S10 users list: search, paginated server-side (NFR-003). */
export function UsersListPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const page = Number(params.get('page') ?? 1);
  const [search, setSearch] = useState(q);

  const query = useQuery({
    queryKey: ['admin', 'users', q, page],
    queryFn: async () =>
      (
        await http.get<UserPage>('/admin/users', {
          params: { q: q || undefined, page, pageSize: PAGE_SIZE },
        })
      ).data,
    placeholderData: keepPreviousData,
  });

  const go = (next: { q?: string; page?: number }) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (next.q !== undefined) n.set('q', next.q);
      n.set('page', String(next.page ?? 1));
      if (!n.get('q')) n.delete('q');
      return n;
    });

  return (
    <>
      <PageHeader
        title="Users"
        breadcrumbs={[{ label: 'Administration' }, { label: 'Users' }]}
        actions={
          <>
            <Link to="/admin/users/import" className={buttonVariants({ variant: 'secondary' })}>
              <Upload aria-hidden /> Bulk import
            </Link>
            <Link to="/admin/users/new" className={buttonVariants()}>
              <Plus aria-hidden /> Add user
            </Link>
          </>
        }
      />
      <form
        role="search"
        className="mb-4 flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: search.trim() });
        }}
      >
        <Input
          aria-label="Search by name or email"
          placeholder="Search by name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <DataView
        label="users"
        isLoading={query.isLoading}
        error={query.error}
        data={query.data}
        onRetry={() => void query.refetch()}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState icon={Users} title={q ? `No users match "${q}".` : 'No users yet.'} />}
      >
        {(d) => (
          <>
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left">
                <caption className="sr-only">Users, page {d.page}</caption>
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <tr>
                    <th scope="col" className="p-3">
                      Name
                    </th>
                    <th scope="col" className="p-3">
                      Email
                    </th>
                    <th scope="col" className="p-3">
                      Office
                    </th>
                    <th scope="col" className="p-3">
                      Roles
                    </th>
                    <th scope="col" className="p-3">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((u) => (
                    <tr key={u.id} className="border-b border-slate-100 last:border-0">
                      <td className="p-3">
                        <Link
                          to={`/admin/users/${u.id}`}
                          className="font-medium text-navy-700 hover:underline"
                        >
                          {fullName(u)}
                        </Link>
                      </td>
                      <td className="p-3">{u.email}</td>
                      <td className="p-3">{u.office.name}</td>
                      <td className="p-3">{u.roles.map((r) => ROLE_LABELS[r]).join(', ')}</td>
                      <td className="p-3">
                        {u.status === 'DEACTIVATED' ? (
                          <Badge variant="secondary">Deactivated</Badge>
                        ) : u.locked ? (
                          <Badge variant="destructive">Locked</Badge>
                        ) : (
                          <Badge variant="outline">Active</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav aria-label="Pagination" className="mt-4 flex items-center justify-between">
              <p className="text-slate-600">
                {(d.page - 1) * d.pageSize + 1}–{Math.min(d.page * d.pageSize, d.total)} of{' '}
                {d.total}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={d.page <= 1}
                  onClick={() => go({ page: d.page - 1 })}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={d.page * d.pageSize >= d.total}
                  onClick={() => go({ page: d.page + 1 })}
                >
                  Next
                </Button>
              </div>
            </nav>
          </>
        )}
      </DataView>
    </>
  );
}
