import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Icon, one-line explanation and the next action (design-system §7.7). */
export function EmptyState({
  icon: Icon,
  title,
  action,
}: {
  icon: LucideIcon;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
      <Icon aria-hidden className="size-8 text-slate-500" />
      <p className="text-base text-slate-700">{title}</p>
      {action}
    </div>
  );
}
