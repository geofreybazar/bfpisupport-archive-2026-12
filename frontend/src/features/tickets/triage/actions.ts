import { useQuery } from '@tanstack/react-query';
import type { BulkResult, Priority } from '@isupport/shared';
import { ApiClientError, http } from '@/service/http';

/** The ticket a dialog acts on: enough to show it and to send its version (R-13). */
export interface ActionTarget {
  referenceNumber: string;
  subject: string;
  version: number;
  requesterUrgency?: Priority | null;
  priority?: Priority | null;
}

export interface AssignableTeam {
  id: number;
  name: string;
  tier: number;
  office: string;
  isDefault: boolean;
  members: { id: string; name: string; isLead: boolean; openCount: number }[];
}

export const useAssignable = (reference: string) =>
  useQuery({
    queryKey: ['tickets', reference, 'assignable'],
    queryFn: async () =>
      (await http.get<AssignableTeam[]>(`/tickets/${reference}/assignable`)).data,
  });

export const usePriorityDefinitions = () =>
  useQuery({
    queryKey: ['catalog', 'priorities'],
    queryFn: async () =>
      (await http.get<{ priority: Priority; definition: string }[]>('/catalog/priorities')).data,
    staleTime: 60 * 60_000,
  });

export type Outcome =
  | { ok: true }
  | { ok: false; changed: { version: number } }
  | { ok: false; fields: Record<string, string>; message?: string };

/** Posts an action and turns the error into what a dialog shows (W14c on 409 TICKET_CHANGED). */
export async function postAction(path: string, body: object): Promise<Outcome> {
  try {
    await http.post(path, body);
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiClientError && e.code === 'TICKET_CHANGED') {
      const current = e.current as { version?: number } | undefined;
      return { ok: false, changed: { version: current?.version ?? 0 } };
    }
    if (e instanceof ApiClientError && e.fields?.length) {
      return { ok: false, fields: Object.fromEntries(e.fields.map((f) => [f.path, f.message])) };
    }
    return {
      ok: false,
      fields: {},
      message: e instanceof ApiClientError ? e.message : 'That did not work. Try again.',
    };
  }
}

/**
 * Bulk priority has no bulk endpoint in the contract, so it runs item by item and reports like the
 * bulk endpoints do. shortcut: up to 100 sequential requests; add POST /tickets/bulk/set-priority if slow.
 */
export async function bulkSetPriority(
  items: { reference: string; expectedVersion: number }[],
  priority: Priority,
): Promise<BulkResult[]> {
  const results: BulkResult[] = [];
  for (const i of items) {
    const r = await postAction(`/tickets/${i.reference}/actions/set-priority`, {
      expectedVersion: i.expectedVersion,
      priority,
    });
    results.push(
      r.ok
        ? { reference: i.reference, ok: true }
        : {
            reference: i.reference,
            ok: false,
            code: 'changed' in r ? 'TICKET_CHANGED' : 'FAILED',
            message:
              'changed' in r
                ? 'Someone else changed it a moment ago.'
                : (r.message ?? Object.values(r.fields)[0]),
          },
    );
  }
  return results;
}
