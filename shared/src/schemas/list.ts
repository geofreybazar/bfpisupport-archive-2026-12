import { z } from 'zod';

// Server-side pagination for every list (NFR-003, contracts/conventions.md § Lists).
export const PAGE_SIZE_DEFAULT = 25;
export const PAGE_SIZE_MAX = 100;

export const pageQuery = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE_DEFAULT),
});
export type PageQuery = z.infer<typeof pageQuery>;

/** Query arrays arrive as `a,b` or repeated keys; both become an array. */
export const many = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (v) =>
      v === undefined ? undefined : (Array.isArray(v) ? v : String(v).split(',')).filter(Boolean),
    z.array(item).optional(),
  );

/** An allow-listed sort: a field name, optionally prefixed with `-` for descending. */
export function sortParam<const F extends readonly [string, ...string[]]>(fields: F) {
  const allowed = new Set<string>(fields);
  return z
    .string()
    .refine((s) => allowed.has(s.replace(/^-/, '')), { message: 'Unsupported sort field' })
    .transform((s) => ({
      field: s.replace(/^-/, '') as F[number],
      direction: s.startsWith('-') ? ('desc' as const) : ('asc' as const),
    }));
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
