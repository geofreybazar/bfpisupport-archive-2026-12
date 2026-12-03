import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { teamInput, type Role, type TeamInput } from '@isupport/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DataView } from '@/components/common/DataView';
import { FormField } from '@/components/common/FormField';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { http } from '@/service/http';
import { errorsFrom } from '@/features/auth/pages/form-errors';
import { CatalogList, FormErrors, History, OfficeOptions, SaveBar } from '../common';
import { useEntityForm, useOffices } from '../api';
import type { UserPage } from '../users/api';

interface Member {
  id: string;
  firstName: string;
  lastName: string;
  rankOrPosition: string;
  roles: { role: Role }[];
}

interface AdminTeam {
  id: number;
  name: string;
  tier: number;
  isActive: boolean;
  office: { id: number; name: string };
  lead: { id: string; firstName: string; lastName: string } | null;
  members: { user: Member }[];
}

const PATH = '/admin/teams';
const TIERS: Record<number, string> = { 1: 'Tier 1 (Helpdesk)', 2: 'Tier 2', 3: 'Tier 3' };
const person = (m: Pick<Member, 'rankOrPosition' | 'firstName' | 'lastName'>) =>
  `${m.rankOrPosition} ${m.firstName} ${m.lastName}`;

/** W11 teams list (S12, FR-067). */
export function TeamsListPage() {
  return (
    <CatalogList<AdminTeam>
      title="Teams"
      noun="team"
      path={PATH}
      queryKey="teams"
      url="/admin/teams"
      columns={[
        { label: 'Office', cell: (t) => t.office.name },
        { label: 'Tier', cell: (t) => TIERS[t.tier] },
        {
          label: 'Team Lead',
          cell: (t) => (t.lead ? `${t.lead.firstName} ${t.lead.lastName}` : '—'),
        },
        { label: 'Members', cell: (t) => t.members.length },
      ]}
    />
  );
}

/** W11 team detail with members; `new` creates. */
export function TeamDetailPage() {
  const { id = 'new' } = useParams();
  const list = useQuery({
    queryKey: ['admin', 'teams'],
    queryFn: async () => (await http.get<AdminTeam[]>('/admin/teams')).data,
  });
  const team = list.data?.find((t) => String(t.id) === id);
  const title = id === 'new' ? 'Add team' : (team?.name ?? 'Team');
  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[{ label: 'Administration' }, { label: 'Teams', to: PATH }, { label: title }]}
      />
      <DataView
        label="this team"
        isLoading={list.isLoading}
        error={list.error ?? (id !== 'new' && list.data && !team ? new Error('not found') : null)}
        data={list.data}
        onRetry={() => void list.refetch()}
      >
        {() => (
          <div className="space-y-6">
            <TeamForm key={id} team={team} />
            {team && <Members team={team} />}
            {team && <History resource="teams" id={team.id} />}
          </div>
        )}
      </DataView>
    </>
  );
}

function TeamForm({ team }: { team?: AdminTeam }) {
  const navigate = useNavigate();
  const offices = useOffices();
  const form = useEntityForm(
    {
      name: team?.name ?? '',
      officeId: team ? String(team.office.id) : '',
      tier: String(team?.tier ?? 1),
      leadUserId: team?.lead?.id ?? '',
    },
    teamInput,
    (f) => ({
      name: f.name,
      officeId: Number(f.officeId) || 0,
      tier: Number(f.tier),
      leadUserId: f.leadUserId || null,
    }),
    async (body: TeamInput) => {
      if (team) return http.patch(`/admin/teams/${team.id}`, body);
      const { data } = await http.post<AdminTeam>('/admin/teams', body);
      void navigate(`${PATH}/${data.id}`, { replace: true });
    },
  );
  const { f, set, errors } = form;
  const leads = team?.members.filter((m) => m.user.roles.some((r) => r.role === 'TEAM_LEAD')) ?? [];

  return (
    <>
      <form id="team-form" noValidate onSubmit={form.submit} className="space-y-4">
        <FormErrors errors={errors} attempt={form.attempt} />
        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Details</h2>
          <FormField name="name" label="Name" required error={errors['name']}>
            <Input value={f.name} onChange={(e) => set('name', e.target.value)} />
          </FormField>
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              name="officeId"
              label="Office"
              required
              error={errors['officeId'] && 'Choose an office.'}
            >
              <NativeSelect value={f.officeId} onChange={(e) => set('officeId', e.target.value)}>
                <option value="">Choose an office</option>
                {offices.data && <OfficeOptions offices={offices.data} />}
              </NativeSelect>
            </FormField>
            <FormField name="tier" label="Tier" required error={errors['tier']}>
              <NativeSelect value={f.tier} onChange={(e) => set('tier', e.target.value)}>
                {Object.entries(TIERS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          {team && (
            <FormField
              name="leadUserId"
              label="Team Lead"
              hint="Only members who hold the Team Lead role can lead the team."
              error={errors['leadUserId']}
            >
              <NativeSelect
                value={f.leadUserId}
                onChange={(e) => set('leadUserId', e.target.value)}
              >
                <option value="">No lead</option>
                {leads.map((m) => (
                  <option key={m.user.id} value={m.user.id}>
                    {person(m.user)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}
        </section>
        {form.saved && (
          <p role="status" className="text-success-700">
            Changes saved.
          </p>
        )}
      </form>
      <SaveBar
        dirty={form.dirty || !team}
        saving={form.saving}
        onDiscard={team ? form.discard : () => void navigate(PATH)}
        form="team-form"
      />
    </>
  );
}

/** Members save straight away; only active Support Agents and Team Leads can join (server-checked). */
function Members({ team }: { team: AdminTeam }) {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string>();
  const ids = team.members.map((m) => m.user.id);
  const found = useQuery({
    queryKey: ['admin', 'users', 'picker', search],
    queryFn: async () =>
      (await http.get<UserPage>('/admin/users', { params: { q: search, pageSize: 10 } })).data,
    enabled: search.length >= 2,
  });
  const candidates = (found.data?.items ?? []).filter(
    (u) =>
      u.status === 'ACTIVE' &&
      !ids.includes(u.id) &&
      u.roles.some((r) => r === 'SUPPORT_AGENT' || r === 'TEAM_LEAD'),
  );

  const save = async (userIds: string[]) => {
    setError(undefined);
    try {
      await http.put(`/admin/teams/${team.id}/members`, { userIds });
      await qc.invalidateQueries({ queryKey: ['admin', 'teams'] });
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'We could not update the members.');
      setError(page ?? Object.values(fields)[0]);
    }
  };

  return (
    <section
      aria-labelledby="members-h"
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-5"
    >
      <h2 id="members-h" className="text-lg font-semibold">
        Members
      </h2>
      {error && (
        <p role="alert" className="text-danger-700">
          {error}
        </p>
      )}
      {team.members.length === 0 ? (
        <p className="text-slate-600">No members yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {team.members.map(({ user }) => (
            <li key={user.id} className="flex items-center justify-between gap-3 py-2">
              <span>
                {person(user)}
                {team.lead?.id === user.id && (
                  <span className="ml-2 text-slate-600">(Team Lead)</span>
                )}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void save(ids.filter((i) => i !== user.id))}
                aria-label={`Remove ${person(user)}`}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        role="search"
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <div className="min-w-64">
          <FormField
            name="memberSearch"
            label="Add member"
            hint="Support Agents and Team Leads only."
          >
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" />
          </FormField>
        </div>
        <Button type="submit" variant="secondary">
          Find
        </Button>
      </form>
      {search.length >= 2 && found.data && (
        <ul aria-label="People found" className="space-y-1">
          {candidates.length === 0 && (
            <li className="text-slate-600">No Support Agents or Team Leads match.</li>
          )}
          {candidates.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3">
              <span>
                {person(u)} · {u.office.name}
              </span>
              <Button size="sm" variant="secondary" onClick={() => void save([...ids, u.id])}>
                Add <span className="sr-only">{person(u)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
