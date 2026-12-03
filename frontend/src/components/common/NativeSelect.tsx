import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * A styled native select: works with FormField, keyboard type-ahead and screen readers out of the box.
 * shortcut: no search box; switch long lists (offices) to a Combobox once T088 builds one.
 */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-9 w-full rounded-md border border-input bg-white px-2.5 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive md:text-sm',
        className,
      )}
      {...props}
    />
  );
}
