import { useState } from 'react';
import type { BulkResult } from '@isupport/shared';
import type { ActionTarget } from './actions';
import { AssignDialog, BulkPriorityDialog, ReclassifyDialog, RejectDialog } from './dialogs';

export type Kind = 'assign' | 'priority' | 'reclassify' | 'reject';
const dialogByKind = {
  assign: AssignDialog,
  priority: BulkPriorityDialog,
  reclassify: ReclassifyDialog,
  reject: RejectDialog,
};

/** Opens one triage dialog at a time and reports what happened (W13, W14). */
export function useTriageDialogs(
  onBulkDone: (results: BulkResult[], targets: ActionTarget[]) => void,
) {
  const [open, setOpen] = useState<{ kind: Kind; targets: ActionTarget[] } | null>(null);
  const [done, setDone] = useState<string>();
  const Dialog = open ? dialogByKind[open.kind] : null;
  const element =
    open && Dialog ? (
      <Dialog
        key={`${open.kind}-${open.targets.map((t) => t.referenceNumber).join()}`}
        open
        onOpenChange={(o) => !o && setOpen(null)}
        targets={open.targets}
        onDone={(results) => {
          const targets = open.targets;
          setOpen(null);
          if (results) onBulkDone(results, targets);
          else setDone(`${targets[0]!.referenceNumber} updated.`);
        }}
      />
    ) : null;
  return {
    openDialog: (kind: Kind, targets: ActionTarget[]) => setOpen({ kind, targets }),
    element,
    done,
  };
}
