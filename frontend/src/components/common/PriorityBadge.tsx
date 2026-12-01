import { PRIORITY_META, type Priority } from '@isupport/shared';
import { cn } from '@/lib/utils';
import { META_ICONS, TONE_CLASSES } from './icons';

const TEXT_ONLY: Record<string, string> = {
  slate: 'text-slate-600',
  info: 'text-info-700',
};

/** The only priority badge (FR-083). Null means not yet triaged. */
export function PriorityBadge({
  priority,
  className,
}: {
  priority: Priority | null;
  className?: string;
}) {
  if (!priority) return <span className={cn('text-xs text-slate-600', className)}>Not set</span>;
  const meta = PRIORITY_META[priority];
  const Icon = META_ICONS[meta.icon];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-medium whitespace-nowrap',
        meta.filled ? `border ${TONE_CLASSES[meta.tone]}` : TEXT_ONLY[meta.tone],
        className,
      )}
    >
      {Icon && <Icon aria-hidden className="size-3.5" />}
      {meta.label}
    </span>
  );
}
