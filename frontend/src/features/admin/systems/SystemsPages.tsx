import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { systemInput, type SystemInput } from '@isupport/shared';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DataView } from '@/components/common/DataView';
import { FormField } from '@/components/common/FormField';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { http } from '@/service/http';
import { CatalogList, FormErrors, History, OfficeOptions, SaveBar } from '../common';
import { useEntityForm, useOffices } from '../api';

export interface AdminSystem {
  id: number;
  name: string;
  description: string;
  isActive: boolean;
  ownerOffice: { id: number; name: string };
  defaultTeam: { id: number; name: string } | null;
}

const PATH = '/admin/systems';

/** W11 systems list (S12, FR-067). */
export function SystemsListPage() {
  return (
    <CatalogList<AdminSystem>
      title="Systems"
      noun="system"
      path={PATH}
      queryKey="systems"
      url="/admin/systems"
      columns={[
        { label: 'Owner office', cell: (s) => s.ownerOffice.name },
        { label: 'Default team', cell: (s) => s.defaultTeam?.name ?? '— (goes to Triage)' },
      ]}
    />
  );
}

/** W11 system detail; `new` creates. */
export function SystemDetailPage() {
  const { id = 'new' } = useParams();
  const list = useQuery({
    queryKey: ['admin', 'systems'],
    queryFn: async () => (await http.get<AdminSystem[]>('/admin/systems')).data,
  });
  const system = list.data?.find((s) => String(s.id) === id);
  const title = id === 'new' ? 'Add system' : (system?.name ?? 'System');
  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: 'Administration' },
          { label: 'Systems', to: PATH },
          { label: title },
        ]}
      />
      <DataView
        label="this system"
        isLoading={list.isLoading}
        error={list.error ?? (id !== 'new' && list.data && !system ? new Error('not found') : null)}
        data={list.data}
        onRetry={() => void list.refetch()}
      >
        {() => <SystemForm key={id} system={system} />}
      </DataView>
    </>
  );
}

function SystemForm({ system }: { system?: AdminSystem }) {
  const navigate = useNavigate();
  const offices = useOffices();
  const teams = useQuery({
    queryKey: ['admin', 'teams'],
    queryFn: async () =>
      (await http.get<{ id: number; name: string; isActive: boolean }[]>('/admin/teams')).data,
  });
  const form = useEntityForm(
    {
      name: system?.name ?? '',
      description: system?.description ?? '',
      ownerOfficeId: system ? String(system.ownerOffice.id) : '',
      defaultTeamId: system?.defaultTeam ? String(system.defaultTeam.id) : '',
      isActive: system?.isActive ?? true,
    },
    systemInput,
    (f) => ({
      ...f,
      ownerOfficeId: Number(f.ownerOfficeId) || 0,
      defaultTeamId: f.defaultTeamId ? Number(f.defaultTeamId) : null,
    }),
    async (body: SystemInput) => {
      if (system) return http.patch(`/admin/systems/${system.id}`, body);
      const { data } = await http.post<AdminSystem>('/admin/systems', body);
      void navigate(`${PATH}/${data.id}`, { replace: true });
    },
  );
  const { f, set, errors } = form;

  return (
    <>
      <form id="system-form" noValidate onSubmit={form.submit} className="space-y-4">
        <FormErrors errors={errors} attempt={form.attempt} />
        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Details</h2>
          <FormField name="name" label="Name" required error={errors['name']}>
            <Input value={f.name} onChange={(e) => set('name', e.target.value)} />
          </FormField>
          <FormField name="description" label="Description" error={errors['description']}>
            <Textarea
              value={f.description}
              onChange={(e) => set('description', e.target.value)}
              rows={2}
            />
          </FormField>
          <FormField
            name="ownerOfficeId"
            label="Owner office"
            required
            error={errors['ownerOfficeId'] && 'Choose the owner office.'}
          >
            <NativeSelect
              value={f.ownerOfficeId}
              onChange={(e) => set('ownerOfficeId', e.target.value)}
            >
              <option value="">Choose an office</option>
              {offices.data && <OfficeOptions offices={offices.data} />}
            </NativeSelect>
          </FormField>
          <FormField
            name="defaultTeamId"
            label="Default support team"
            hint="Empty means new tickets for this system go to the Triage queue."
            error={errors['defaultTeamId']}
          >
            <NativeSelect
              value={f.defaultTeamId}
              onChange={(e) => set('defaultTeamId', e.target.value)}
            >
              <option value="">None (Triage)</option>
              {teams.data
                ?.filter((t) => t.isActive)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </NativeSelect>
          </FormField>
          <label className="flex items-center gap-2">
            <Checkbox checked={f.isActive} onCheckedChange={(v) => set('isActive', v)} />
            Active
            <span className="text-slate-600">
              — inactive systems can't be chosen on new tickets
            </span>
          </label>
        </section>
        {form.saved && (
          <p role="status" className="text-success-700">
            Changes saved.
          </p>
        )}
      </form>
      {system && (
        <div className="mt-6">
          <History resource="systems" id={system.id} />
        </div>
      )}
      <SaveBar
        dirty={form.dirty || !system}
        saving={form.saving}
        onDiscard={system ? form.discard : () => void navigate(PATH)}
        form="system-form"
      />
    </>
  );
}
