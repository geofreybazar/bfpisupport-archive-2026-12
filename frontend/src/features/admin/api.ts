import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { OfficeLevel } from '@isupport/shared';
import { http } from '@/service/http';
import { errorsFrom } from '@/features/auth/pages/form-errors';

export interface Office {
  id: number;
  code: string;
  name: string;
  level: OfficeLevel;
  parentId: number | null;
  path: string;
  isActive: boolean;
}

export const OFFICES_KEY = ['admin', 'offices'] as const;

/** The admin's office subtree, ordered by path (parents before children). */
export const useOffices = () =>
  useQuery({
    queryKey: OFFICES_KEY,
    queryFn: async () => (await http.get<Office[]>('/admin/offices')).data,
  });

/** Depth below the admin's top office, from the materialised path `/1/2/3/`. */
export const depth = (o: Office, all: Office[]) =>
  o.path.split('/').length - Math.min(...all.map((x) => x.path.split('/').length));

/** Downloads text as a file (problem reports, recovery codes). */
export function downloadText(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}

/**
 * Form state for an admin detail page (W11/W12): dirty tracking for the SaveBar, client validation
 * with the shared schema, then the server call; field errors come back keyed by field name.
 */
export function useEntityForm<F extends object, B>(
  initial: F,
  schema: {
    safeParse: (
      v: unknown,
    ) =>
      | { success: true; data: B }
      | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
  },
  toBody: (f: F) => unknown,
  send: (body: B) => Promise<unknown>,
) {
  const qc = useQueryClient();
  const [base, setBase] = useState(initial);
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const set = <K extends keyof F>(k: K, v: F[K]) => {
    setSaved(false);
    setF((p) => ({ ...p, [k]: v }));
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setAttempt((a) => a + 1);
    const parsed = schema.safeParse(toBody(f));
    if (!parsed.success) {
      const local: Record<string, string> = {};
      for (const i of parsed.error.issues) local[String(i.path[0])] ??= i.message;
      return setErrors(local);
    }
    setSaving(true);
    try {
      await send(parsed.data);
      await qc.invalidateQueries({ queryKey: ['admin'] });
      setErrors({});
      setBase(f);
      setSaved(true);
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'We could not save. Try again.');
      setErrors(page ? { form: page } : fields);
    } finally {
      setSaving(false);
    }
  };
  return {
    f,
    set,
    errors,
    attempt,
    saving,
    saved,
    submit,
    dirty: JSON.stringify(f) !== JSON.stringify(base),
    discard: () => (setF(base), setErrors({})),
  };
}
