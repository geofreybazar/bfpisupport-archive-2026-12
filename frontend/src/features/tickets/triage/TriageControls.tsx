import type { BulkResult } from '@isupport/shared';
import { CircleCheck, MoreHorizontal, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ActionTarget } from './actions';
import type { Kind } from './useTriageDialogs';

/** The ⋯ menu on a triage row. */
export function RowActions({
  target,
  onOpen,
}: {
  target: ActionTarget;
  onOpen: (kind: Kind, targets: ActionTarget[]) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions for ${target.referenceNumber}`}
        className="relative z-10 inline-flex size-8 items-center justify-center rounded-md hover:bg-slate-100"
      >
        <MoreHorizontal aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onOpen('assign', [target])}>Assign…</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onOpen('reclassify', [target])}>
          Change category or system…
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onOpen('reject', [target])}>Reject…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** W14b: shown while rows are ticked; at most 100 per action. */
export function BulkBar({
  selected,
  total,
  onSelectAll,
  onClear,
  onOpen,
}: {
  selected: ActionTarget[];
  total: number;
  onSelectAll: () => void;
  onClear: () => void;
  onOpen: (kind: Kind, targets: ActionTarget[]) => void;
}) {
  if (!selected.length) return null;
  const tooMany = selected.length > 100;
  const act = (kind: Kind) => () => onOpen(kind, selected);
  return (
    <div
      role="region"
      aria-label="Bulk actions"
      className="fixed inset-x-0 bottom-[var(--bottom-bar,0px)] z-30 flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white p-3 shadow-md md:sticky md:top-2 md:bottom-auto md:mb-3 md:rounded-lg md:border"
    >
      <span className="font-medium">{selected.length} selected</span>
      {total > selected.length && total <= 100 && (
        <Button variant="link" onClick={onSelectAll}>
          Select all {total} on this filter
        </Button>
      )}
      {tooMany && <span className="text-danger-700">Select up to 100 tickets at a time.</span>}
      <div className="ml-auto flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={tooMany} onClick={act('assign')}>
          Assign team…
        </Button>
        <Button size="sm" variant="secondary" disabled={tooMany} onClick={act('priority')}>
          Set priority…
        </Button>
        <Button size="sm" variant="secondary" disabled={tooMany} onClick={act('reject')}>
          Reject…
        </Button>
        <Button size="sm" variant="ghost" onClick={onClear}>
          Clear selection
        </Button>
      </div>
    </div>
  );
}

/** Per-item results after a bulk action; failures can be selected again (W14b). */
export function BulkResults({
  results,
  onReselect,
  onDismiss,
}: {
  results: BulkResult[];
  onReselect: (refs: string[]) => void;
  onDismiss: () => void;
}) {
  const ok = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  return (
    <section
      role="status"
      className="mb-3 space-y-2 rounded-lg border border-slate-200 bg-white p-4"
    >
      {ok > 0 && (
        <p className="flex items-center gap-2">
          <CircleCheck aria-hidden className="size-4 text-success-700" />
          {ok} {ok === 1 ? 'ticket' : 'tickets'} updated.
        </p>
      )}
      {failed.length > 0 && (
        <>
          <p className="flex items-center gap-2">
            <TriangleAlert aria-hidden className="size-4 text-warning-700" />
            {failed.length} {failed.length === 1 ? 'ticket was' : 'tickets were'} not changed:
          </p>
          <ul className="ml-6 space-y-1 text-sm">
            {failed.map((r) => (
              <li key={r.reference}>
                <span className="font-mono">{r.reference}</span> {r.message}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="flex gap-2">
        {failed.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onReselect(failed.map((r) => r.reference))}
          >
            Select the {failed.length} again
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          Done
        </Button>
      </div>
    </section>
  );
}
