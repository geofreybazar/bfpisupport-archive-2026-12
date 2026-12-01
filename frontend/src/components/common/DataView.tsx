import type { ReactNode } from 'react';
import { CircleAlert, Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiClientError } from '@/service/http';

interface Props<T> {
  isLoading: boolean;
  error: unknown;
  data: T | undefined;
  isEmpty?: (data: T) => boolean;
  onRetry?: () => void;
  /** Skeleton matching the final layout (design-system §7.7). */
  loading?: ReactNode;
  empty?: ReactNode;
  label: string;
  children: (data: T) => ReactNode;
}

/** Enforces the four view states for every data-driven region (FR-082, design-system §7.7, W7). */
export function DataView<T>({
  isLoading,
  error,
  data,
  isEmpty,
  onRetry,
  loading,
  empty,
  label,
  children,
}: Props<T>) {
  if (isLoading) {
    return (
      <div aria-busy="true" aria-label={`Loading ${label}`} className="space-y-2">
        {loading ?? [0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
      </div>
    );
  }
  if (error || data === undefined) {
    const requestId = error instanceof ApiClientError ? error.requestId : undefined;
    return (
      <div
        role="alert"
        className="rounded-lg border border-danger-200 bg-danger-50 p-4 text-danger-700"
      >
        <p className="flex items-center gap-2 font-medium">
          <CircleAlert aria-hidden className="size-4" />
          We could not load {label}.
        </p>
        <p className="mt-1 text-slate-700">Check your connection and try again.</p>
        {requestId && (
          <p className="mt-1 text-xs text-slate-600">Reference for support: {requestId}</p>
        )}
        {onRetry && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );
  }
  if (isEmpty?.(data)) {
    return (
      empty ?? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-slate-300 p-8 text-center">
          <Inbox aria-hidden className="size-6 text-slate-500" />
          <p className="text-slate-600">Nothing here yet.</p>
        </div>
      )
    );
  }
  return <>{children(data)}</>;
}
