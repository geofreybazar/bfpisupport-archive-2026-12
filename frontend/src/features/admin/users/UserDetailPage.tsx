import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createUserInput, ROLE_LABELS, ROLES, updateUserInput, type Role } from '@isupport/shared';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DataView } from '@/components/common/DataView';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { FormField } from '@/components/common/FormField';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { http } from '@/service/http';
import { errorsFrom, toSummary } from '@/features/auth/pages/form-errors';
import { History, OfficeOptions } from '../common';
import { useOffices } from '../api';
import { fullName, type AdminUser } from './api';

type Form = {
  email: string;
  firstName: string;
  middleName: string;
  lastName: string;
  rankOrPosition: string;
  officeId: string;
  unitId: string;
  contactNumber: string;
  roles: Role[];
};

const EMPTY: Form = {
  email: '',
  firstName: '',
  middleName: '',
  lastName: '',
  rankOrPosition: '',
  officeId: '',
  unitId: '',
  contactNumber: '',
  roles: ['REQUESTER'],
};

const fromUser = (u: AdminUser): Form => ({
  email: u.email,
  firstName: u.firstName,
  middleName: u.middleName ?? '',
  lastName: u.lastName,
  rankOrPosition: u.rankOrPosition,
  officeId: String(u.officeId),
  unitId: u.unitId ? String(u.unitId) : '',
  contactNumber: u.contactNumber ?? '',
  roles: u.roles,
});

const toBody = (f: Form) => ({
  firstName: f.firstName,
  middleName: f.middleName || null,
  lastName: f.lastName,
  rankOrPosition: f.rankOrPosition,
  officeId: Number(f.officeId) || 0,
  unitId: f.unitId ? Number(f.unitId) : null,
  contactNumber: f.contactNumber || null,
});

/** S10 user detail: details, roles and account actions; `new` creates (FR-064–FR-066). */
export function UserDetailPage() {
  const { id = 'new' } = useParams();
  const isNew = id === 'new';
  const user = useQuery({
    queryKey: ['admin', 'users', id],
    queryFn: async () => (await http.get<AdminUser>(`/admin/users/${id}`)).data,
    enabled: !isNew,
  });
  const title = isNew ? 'Add user' : user.data ? fullName(user.data) : 'User';
  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: 'Administration' },
          { label: 'Users', to: '/admin/users' },
          { label: title },
        ]}
      />
      {isNew ? (
        <UserForm initial={EMPTY} />
      ) : (
        <DataView
          label="this user"
          isLoading={user.isLoading}
          error={user.error}
          data={user.data}
          onRetry={() => void user.refetch()}
        >
          {(u) => (
            <div className="space-y-6">
              <UserForm key={u.id + u.roles.join()} initial={fromUser(u)} user={u} />
              <AccountActions user={u} />
              <History resource="users" id={u.id} />
            </div>
          )}
        </DataView>
      )}
    </>
  );
}

function UserForm({ initial, user }: { initial: Form; user?: AdminUser }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const offices = useOffices();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const units = useQuery({
    queryKey: ['admin', 'units', f.officeId],
    queryFn: async () =>
      (
        await http.get<{ id: number; name: string; isActive: boolean }[]>(
          `/admin/offices/${f.officeId}/units`,
        )
      ).data,
    enabled: !!f.officeId,
  });

  const set = (k: keyof Form) => (e: { target: { value: string } }) => {
    setSaved(false);
    setF((p) => ({ ...p, [k]: e.target.value, ...(k === 'officeId' ? { unitId: '' } : {}) }));
  };
  const toggleRole = (r: Role, on: boolean) =>
    setF((p) => ({ ...p, roles: on ? [...p.roles, r] : p.roles.filter((x) => x !== r) }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setAttempt((a) => a + 1);
    setSaved(false);
    const body = user ? toBody(f) : { ...toBody(f), email: f.email, roles: f.roles };
    const parsed = (user ? updateUserInput : createUserInput).safeParse(body);
    if (!parsed.success) {
      const local: Record<string, string> = {};
      for (const i of parsed.error.issues) {
        const k = String(i.path[0]);
        local[k] ??= k === 'officeId' ? 'Choose an office.' : i.message;
      }
      return setErrors(local);
    }
    setBusy(true);
    try {
      if (user) {
        await http.patch(`/admin/users/${user.id}`, parsed.data);
        if (f.roles.join() !== user.roles.join())
          await http.put(`/admin/users/${user.id}/roles`, { roles: f.roles });
        await qc.invalidateQueries({ queryKey: ['admin', 'users'] });
        setErrors({});
        setSaved(true);
      } else {
        const { data } = await http.post<AdminUser>('/admin/users', parsed.data);
        await qc.invalidateQueries({ queryKey: ['admin', 'users'] });
        void navigate(`/admin/users/${data.id}`, { replace: true, state: { created: true } });
      }
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'We could not save this user. Try again.');
      setErrors(page ? { form: page } : fields);
    } finally {
      setBusy(false);
    }
  };

  const text = (k: keyof Form, label: string, required = false, extra = {}) => (
    <FormField name={k} label={label} required={required} error={errors[k]}>
      <Input value={f[k] as string} onChange={set(k)} {...extra} />
    </FormField>
  );

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      <ErrorSummary errors={toSummary(errors)} focusKey={attempt} />
      <section
        aria-labelledby="details-h"
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-5"
      >
        <h2 id="details-h" className="text-lg font-semibold">
          Details
        </h2>
        {user ? (
          <p>
            <span className="text-slate-600">Email </span>
            {user.email}
          </p>
        ) : (
          text('email', 'Email', true, { type: 'email', autoComplete: 'off' })
        )}
        <div className="grid gap-4 md:grid-cols-3">
          {text('firstName', 'First name', true)}
          {text('middleName', 'Middle name')}
          {text('lastName', 'Last name', true)}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {text('rankOrPosition', 'Rank or position', true)}
          {text('contactNumber', 'Contact number', false, { inputMode: 'tel' })}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <FormField name="officeId" label="Office" required error={errors['officeId']}>
            <NativeSelect value={f.officeId} onChange={set('officeId')}>
              <option value="">Choose an office</option>
              {offices.data && <OfficeOptions offices={offices.data} />}
            </NativeSelect>
          </FormField>
          <FormField name="unitId" label="Unit" error={errors['unitId']}>
            <NativeSelect value={f.unitId} onChange={set('unitId')} disabled={!units.data?.length}>
              <option value="">None</option>
              {units.data
                ?.filter((u) => u.isActive)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </NativeSelect>
          </FormField>
        </div>
      </section>
      <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
        <legend className="px-1 text-lg font-semibold">Roles</legend>
        <p className="text-slate-600">Everyone is a Requester. Add the roles this person needs.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {ROLES.map((r) => (
            <label key={r} className="flex items-center gap-2">
              <Checkbox
                checked={f.roles.includes(r)}
                disabled={r === 'REQUESTER'}
                onCheckedChange={(on) => toggleRole(r, on)}
              />
              {ROLE_LABELS[r]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : user ? 'Save changes' : 'Add user'}
        </Button>
        {saved && (
          <p role="status" className="text-success-700">
            Changes saved.
          </p>
        )}
      </div>
      {!user && (
        <p className="text-slate-600">The new user receives a link to set their own password.</p>
      )}
    </form>
  );
}

function AccountActions({ user }: { user: AdminUser }) {
  const qc = useQueryClient();
  const [temp, setTemp] = useState<string>();
  const [error, setError] = useState<string>();
  const act = (path: string) => async () => {
    setError(undefined);
    try {
      const { data } = await http.post<{ temporaryPassword?: string } | undefined>(
        `/admin/users/${user.id}/${path}`,
      );
      if (data?.temporaryPassword) setTemp(data.temporaryPassword);
      await qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    } catch (err) {
      setError(errorsFrom(err, 'That did not work. Try again.').page);
    }
  };
  const active = user.status === 'ACTIVE';

  return (
    <section
      aria-labelledby="account-h"
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-5"
    >
      <h2 id="account-h" className="text-lg font-semibold">
        Account
      </h2>
      <div className="flex flex-wrap gap-2">
        <Badge variant={active ? 'outline' : 'secondary'}>
          {active ? 'Active' : 'Deactivated'}
        </Badge>
        {user.locked && <Badge variant="destructive">Locked</Badge>}
        <Badge variant="outline">Two-step verification {user.mfaEnabled ? 'on' : 'off'}</Badge>
      </div>
      {error && (
        <p role="alert" className="text-danger-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <ConfirmDialog
          title="Reset this user's password?"
          description="They are signed out everywhere and must use the temporary password we show you next, then choose a new one."
          confirmLabel="Reset password"
          onConfirm={act('reset-password')}
          trigger={<Button variant="secondary">Reset password</Button>}
        />
        {user.locked && (
          <Button variant="secondary" onClick={() => void act('unlock')()}>
            Unlock account
          </Button>
        )}
        {user.mfaEnabled && (
          <ConfirmDialog
            title="Reset two-step verification?"
            description="Their authenticator and recovery codes stop working. They set it up again at their next sign-in."
            confirmLabel="Reset two-step verification"
            onConfirm={act('reset-mfa')}
            trigger={<Button variant="secondary">Reset two-step verification</Button>}
          />
        )}
        {active ? (
          <ConfirmDialog
            danger
            title="Deactivate this user?"
            description="They are signed out and can no longer sign in. Their open tickets are flagged for reassignment. You can reactivate them later."
            confirmLabel="Deactivate user"
            onConfirm={act('deactivate')}
            trigger={<Button variant="secondary">Deactivate user</Button>}
          />
        ) : (
          <Button variant="secondary" onClick={() => void act('reactivate')()}>
            Reactivate user
          </Button>
        )}
      </div>
      <Dialog open={!!temp} onOpenChange={(o) => !o && setTemp(undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Temporary password</DialogTitle>
            <DialogDescription>
              Give this to the user in person or by phone. It is shown only once, and they must
              change it when they sign in.
            </DialogDescription>
          </DialogHeader>
          <code
            data-testid="temporary-password"
            className="rounded bg-slate-100 p-3 font-mono text-base"
          >
            {temp}
          </code>
          <DialogFooter>
            <Button onClick={() => setTemp(undefined)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
