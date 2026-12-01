import { cloneElement, isValidElement, useId, type ReactElement } from 'react';
import { CircleAlert } from 'lucide-react';

interface Props {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  /** The control; it receives id, aria-describedby, aria-invalid and aria-required. */
  children: ReactElement<Record<string, unknown>>;
  /** Field name used by ErrorSummary links (`#field-<name>`). */
  name: string;
}

/** Label above, hint below the label, error below the control, all linked (design-system §7.2, FR-080). */
export function FormField({ label, required, hint, error, children, name }: Props) {
  const uid = useId();
  const id = `field-${name}`;
  const hintId = hint ? `${uid}-hint` : undefined;
  const errorId = error ? `${uid}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium text-slate-900">
        {label}
        {required && <span className="font-normal text-slate-600"> (required)</span>}
      </label>
      {hint && (
        <p id={hintId} className="text-slate-600">
          {hint}
        </p>
      )}
      {isValidElement(children) &&
        cloneElement(children, {
          id,
          'aria-describedby': describedBy,
          'aria-invalid': error ? true : undefined,
          'aria-required': required || undefined,
        })}
      {error && (
        <p id={errorId} className="flex items-center gap-1 text-danger-700">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
