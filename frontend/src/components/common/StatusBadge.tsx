import { TICKET_STATUS_META, type TicketStatus } from '@isupport/shared';
import { cn } from '@/lib/utils';
import { META_ICONS, TONE_CLASSES } from './icons';

interface Props {
  status: TicketStatus;
  /** Requesters see plain-language wording; staff see short names (design-system §6.1). */
  audience?: 'staff' | 'requester';
  className?: string;
}

/** The only status badge (FR-083): text + icon + colour, never colour alone. */
export function StatusBadge({ status, audience = 'staff', className }: Props) {
  const meta = TICKET_STATUS_META[status];
  const Icon = META_ICONS[meta.icon];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE_CLASSES[meta.tone],
        meta.dashed && 'border-dashed border-slate-500',
        className,
      )}
    >
      {Icon && <Icon aria-hidden className="size-3.5" />}
      {audience === 'requester' ? meta.requesterLabel : meta.label}
    </span>
  );
}
