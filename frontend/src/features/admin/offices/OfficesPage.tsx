import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { OFFICE_LEVEL_LABELS, OFFICE_LEVELS, createOfficeInput } from '@isupport/shared';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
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
import { FormField } from '@/components/common/FormField';
import { NativeSelect } from '@/components/common/NativeSelect';
import { PageHeader } from '@/components/common/PageHeader';
import { http } from '@/service/http';
import { errorsFrom } from '@/features/auth/pages/form-errors';
import { History } from '../common';
import { OFFICES_KEY, useOffices, type Office } from '../api';
import { OfficeTree } from './OfficeTree';

const nextLevel = (o: Office) => OFFICE_LEVELS[OFFICE_LEVELS.indexOf(o.level) + 1];

/** W10 office tree with a detail pane (S11, FR-062). */
export function OfficesPage() {
  const offices = useOffices();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [adding, setAdding] = useState(false);

  const all = offices.data ?? [];
  const shown = showInactive ? all : all.filter((o) => o.isActive);
  const selected = all.find((o) => o.id === selectedId) ?? null;

  return (
    <>
      <PageHeader
        title="Offices"
        breadcrumbs={[{ label: 'Administration' }, { label: 'Offices' }]}
        actions={
          <Button
            onClick={() => setAdding(true)}
            disabled={!selected || !nextLevel(selected) || !selected.isActive}
            title={selected ? undefined : 'Select the parent office first'}
          >
            <Plus aria-hidden /> Add office
          </Button>
        }
      />
      <DataView
        label="offices"
        isLoading={offices.isLoading}
        error={offices.error}
        data={offices.data}
        onRetry={() => void offices.refetch()}
      >
        {() => (
          <div className="grid gap-6 lg:grid-cols-[minmax(16rem,22rem)_1fr]">
            <section
              aria-label="Office tree"
              className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
            >
              <Input
                type="search"
                aria-label="Find office or code"
                placeholder="Find office or code"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <OfficeTree
                offices={shown}
                selectedId={selectedId}
                onSelect={setSelectedId}
                filter={filter}
              />
              <label className="flex items-center gap-2 text-slate-700">
                <Checkbox checked={showInactive} onCheckedChange={setShowInactive} />
                Show inactive
              </label>
            </section>
            {selected ? (
              <OfficeDetail key={selected.id} office={selected} offices={all} />
            ) : (
              <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-slate-600">
                Select an office to see its details.
              </p>
            )}
          </div>
        )}
      </DataView>
      {selected && adding && (
        <AddOfficeDialog
          parent={selected}
          onDone={(id) => (setAdding(false), id && setSelectedId(id))}
        />
      )}
    </>
  );
}

function useSaver() {
  const qc = useQueryClient();
  const [error, setError] = useState<string>();
  const run = async (fn: () => Promise<unknown>) => {
    setError(undefined);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: OFFICES_KEY });
      return true;
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'That did not work. Try again.');
      setError(page ?? Object.values(fields)[0]);
      return false;
    }
  };
  return { error, run };
}

function OfficeDetail({ office, offices }: { office: Office; offices: Office[] }) {
  const [name, setName] = useState(office.name);
  const [saved, setSaved] = useState(false);
  const { error, run } = useSaver();
  const parent = offices.find((o) => o.id === office.parentId);
  const activeChildren = offices.some((o) => o.parentId === office.id && o.isActive);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(await run(() => http.patch(`/admin/offices/${office.id}`, { name })));
  };

  return (
    <section
      aria-labelledby="office-h"
      className="space-y-5 rounded-lg border border-slate-200 bg-white p-5"
    >
      <h2 id="office-h" className="text-lg font-semibold">
        {office.name}
      </h2>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-danger-200 bg-danger-50 p-3 text-danger-700"
        >
          {error}
        </p>
      )}
      <dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-slate-600">Code</dt>
          <dd>{office.code}</dd>
        </div>
        <div>
          <dt className="text-slate-600">Level</dt>
          <dd>{OFFICE_LEVEL_LABELS[office.level]}</dd>
        </div>
        <div>
          <dt className="text-slate-600">Parent</dt>
          <dd className="flex flex-wrap items-center gap-2">
            {parent?.name ?? '—'}
            {office.level !== 'NHQ' && office.isActive && (
              <MoveDialog office={office} offices={offices} />
            )}
          </dd>
        </div>
        <div>
          <dt className="text-slate-600">Status</dt>
          <dd>{office.isActive ? '● Active' : '○ Inactive'}</dd>
        </div>
      </dl>
      <form noValidate onSubmit={save} className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <FormField name="officeName" label="Name" required>
            <Input
              value={name}
              onChange={(e) => {
                setSaved(false);
                setName(e.target.value);
              }}
            />
          </FormField>
        </div>
        <Button type="submit" disabled={name.trim() === office.name}>
          Save changes
        </Button>
        {saved && (
          <p role="status" className="text-success-700">
            Saved.
          </p>
        )}
      </form>
      <Units officeId={office.id} editable={office.isActive} />
      {office.isActive && (
        <div className="border-t border-slate-200 pt-4">
          {activeChildren ? (
            <p className="text-slate-600">
              To deactivate this office, first deactivate or move the offices under it.
            </p>
          ) : (
            <ConfirmDialog
              danger
              title={`Deactivate ${office.name}?`}
              description="It can no longer be chosen for users, teams or systems. This is blocked while it still has active users."
              confirmLabel="Deactivate office"
              onConfirm={() => run(() => http.post(`/admin/offices/${office.id}/deactivate`))}
              trigger={<Button variant="secondary">Deactivate office</Button>}
            />
          )}
        </div>
      )}
      <History resource="offices" id={office.id} />
    </section>
  );
}

function Units({ officeId, editable }: { officeId: number; editable: boolean }) {
  const qc = useQueryClient();
  const key = ['admin', 'units', String(officeId)];
  const units = useQuery({
    queryKey: key,
    queryFn: async () =>
      (
        await http.get<{ id: number; name: string; isActive: boolean }[]>(
          `/admin/offices/${officeId}/units`,
        )
      ).data,
  });
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();

  const add = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await http.post(`/admin/offices/${officeId}/units`, { name });
      setName('');
      setError(undefined);
      await qc.invalidateQueries({ queryKey: key });
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'We could not add the unit.');
      setError(page ?? Object.values(fields)[0]);
    }
  };

  return (
    <div className="space-y-2">
      <h3 className="font-medium">Units</h3>
      <p className="text-slate-700">
        {units.data
          ?.filter((u) => u.isActive)
          .map((u) => u.name)
          .join(' · ') || 'No units yet.'}
      </p>
      {editable && (
        <form noValidate onSubmit={add} className="flex flex-wrap items-end gap-2">
          <div className="min-w-56">
            <FormField name="unitName" label="New unit" error={error}>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </FormField>
          </div>
          <Button type="submit" variant="secondary" disabled={!name.trim()}>
            Add unit
          </Button>
        </form>
      )}
    </div>
  );
}

function MoveDialog({ office, offices }: { office: Office; offices: Office[] }) {
  const [open, setOpen] = useState(false);
  const [parentId, setParentId] = useState('');
  const { error, run } = useSaver();
  // Only offices one level up are valid parents (R-09).
  const parentLevel = OFFICE_LEVELS[OFFICE_LEVELS.indexOf(office.level) - 1];
  const options = offices.filter(
    (o) => o.isActive && o.level === parentLevel && o.id !== office.parentId,
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (
      parentId &&
      (await run(() =>
        http.post(`/admin/offices/${office.id}/move`, { parentId: Number(parentId) }),
      ))
    )
      setOpen(false);
  };

  return (
    <>
      <Button variant="link" onClick={() => setOpen(true)}>
        Move…
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form noValidate onSubmit={submit} className="grid gap-5">
            <DialogHeader>
              <DialogTitle>Move {office.name}</DialogTitle>
              <DialogDescription>
                The scope of every office and user under it changes with it.
              </DialogDescription>
            </DialogHeader>
            <FormField name="newParent" label="New parent office" required error={error}>
              <NativeSelect value={parentId} onChange={(e) => setParentId(e.target.value)}>
                <option value="">Choose an office</option>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.code})
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <DialogFooter>
              <Button type="submit" disabled={!parentId}>
                Move office
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AddOfficeDialog({ parent, onDone }: { parent: Office; onDone: (id?: number) => void }) {
  const level = nextLevel(parent)!;
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const qc = useQueryClient();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = createOfficeInput.safeParse({ code, name, level, parentId: parent.id });
    if (!parsed.success) {
      return setErrors(
        Object.fromEntries(
          parsed.error.issues.map((i) => [String(i.path[0]), i.message]).reverse(),
        ),
      );
    }
    try {
      const { data } = await http.post<Office>('/admin/offices', parsed.data);
      await qc.invalidateQueries({ queryKey: OFFICES_KEY });
      onDone(data.id);
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'We could not add the office.');
      setErrors(page ? { code: page } : fields);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onDone()}>
      <DialogContent>
        <form noValidate onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Add office</DialogTitle>
            <DialogDescription>
              A new {OFFICE_LEVEL_LABELS[level]} under {parent.name}.
            </DialogDescription>
          </DialogHeader>
          <FormField
            name="code"
            label="Code"
            required
            hint="2–20 letters, digits or hyphens"
            error={errors['code']}
          >
            <Input value={code} onChange={(e) => setCode(e.target.value)} />
          </FormField>
          <FormField name="name" label="Name" required error={errors['name']}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <DialogFooter>
            <Button type="submit">Add office</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
