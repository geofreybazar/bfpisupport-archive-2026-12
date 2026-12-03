import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  categoryInput,
  HANDLING_TYPES,
  type CategoryInput,
  type HandlingType,
} from '@isupport/shared';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DataView } from '@/components/common/DataView';
import { FormField } from '@/components/common/FormField';
import { PageHeader } from '@/components/common/PageHeader';
import { http } from '@/service/http';
import { CatalogList, FormErrors, History, SaveBar } from '../common';
import { useEntityForm } from '../api';

interface AdminCategory {
  id: number;
  name: string;
  description: string;
  handlingType: HandlingType;
  descriptionPrompt: string;
  isComplaint: boolean;
  sortOrder: number;
  isActive: boolean;
}

const PATH = '/admin/categories';
const HANDLING: Record<HandlingType, string> = {
  INCIDENT: 'Incident',
  REQUEST: 'Request',
  INQUIRY: 'Inquiry',
};

/** W11 categories list (S12, FR-067). */
export function CategoriesListPage() {
  return (
    <CatalogList<AdminCategory>
      title="Categories"
      noun="category"
      path={PATH}
      queryKey="categories"
      url="/admin/categories"
      columns={[
        { label: 'Handling type', cell: (c) => HANDLING[c.handlingType] },
        { label: 'Order', cell: (c) => c.sortOrder },
      ]}
    />
  );
}

/** W11 category detail; `new` creates. */
export function CategoryDetailPage() {
  const { id = 'new' } = useParams();
  const list = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: async () => (await http.get<AdminCategory[]>('/admin/categories')).data,
  });
  const category = list.data?.find((c) => String(c.id) === id);
  const title = id === 'new' ? 'Add category' : (category?.name ?? 'Category');
  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: 'Administration' },
          { label: 'Categories', to: PATH },
          { label: title },
        ]}
      />
      <DataView
        label="this category"
        isLoading={list.isLoading}
        error={
          list.error ?? (id !== 'new' && list.data && !category ? new Error('not found') : null)
        }
        data={list.data}
        onRetry={() => void list.refetch()}
      >
        {() => <CategoryForm key={id} category={category} />}
      </DataView>
    </>
  );
}

function CategoryForm({ category }: { category?: AdminCategory }) {
  const navigate = useNavigate();
  const form = useEntityForm(
    {
      name: category?.name ?? '',
      description: category?.description ?? '',
      handlingType: category?.handlingType ?? ('INCIDENT' as HandlingType),
      descriptionPrompt: category?.descriptionPrompt ?? '',
      isComplaint: category?.isComplaint ?? false,
      sortOrder: String(category?.sortOrder ?? 0),
      isActive: category?.isActive ?? true,
    },
    categoryInput,
    (f) => ({ ...f, sortOrder: Number(f.sortOrder) }),
    async (body: CategoryInput) => {
      if (category) return http.patch(`/admin/categories/${category.id}`, body);
      const { data } = await http.post<AdminCategory>('/admin/categories', body);
      void navigate(`${PATH}/${data.id}`, { replace: true });
    },
  );
  const { f, set, errors } = form;

  return (
    <>
      <form id="category-form" noValidate onSubmit={form.submit} className="space-y-4">
        <FormErrors errors={errors} attempt={form.attempt} />
        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Details</h2>
          <FormField name="name" label="Name" required error={errors['name']}>
            <Input value={f.name} onChange={(e) => set('name', e.target.value)} />
          </FormField>
          <FormField
            name="description"
            label="One-line description"
            hint="Shown under the category on New ticket."
            error={errors['description']}
          >
            <Input value={f.description} onChange={(e) => set('description', e.target.value)} />
          </FormField>
          <fieldset className="space-y-2">
            <legend className="font-medium">Handling type (required)</legend>
            <div className="flex flex-wrap gap-4">
              {HANDLING_TYPES.map((h) => (
                <label key={h} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="handlingType"
                    value={h}
                    checked={f.handlingType === h}
                    onChange={() => set('handlingType', h)}
                    className="size-4 accent-navy-700"
                  />
                  {HANDLING[h]}
                </label>
              ))}
            </div>
          </fieldset>
          <FormField
            name="descriptionPrompt"
            label="Description prompt"
            hint="Shown in the description box on New ticket to guide the requester."
            error={errors['descriptionPrompt']}
          >
            <Textarea
              value={f.descriptionPrompt}
              onChange={(e) => set('descriptionPrompt', e.target.value)}
              rows={3}
            />
          </FormField>
          <label className="flex items-center gap-2">
            <Checkbox checked={f.isComplaint} onCheckedChange={(v) => set('isComplaint', v)} />
            Show complaint notice
          </label>
          <FormField
            name="sortOrder"
            label="Sort order"
            hint="Lower numbers come first."
            error={errors['sortOrder']}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={f.sortOrder}
              onChange={(e) => set('sortOrder', e.target.value)}
              className="w-32"
            />
          </FormField>
          <label className="flex items-center gap-2">
            <Checkbox checked={f.isActive} onCheckedChange={(v) => set('isActive', v)} />
            Active
          </label>
        </section>
        {form.saved && (
          <p role="status" className="text-success-700">
            Changes saved.
          </p>
        )}
      </form>
      {category && (
        <div className="mt-6">
          <History resource="categories" id={category.id} />
        </div>
      )}
      <SaveBar
        dirty={form.dirty || !category}
        saving={form.saving}
        onDiscard={category ? form.discard : () => void navigate(PATH)}
        form="category-form"
      />
    </>
  );
}
