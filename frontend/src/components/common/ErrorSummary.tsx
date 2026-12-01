import { useEffect, useRef } from 'react';

export interface SummaryError {
  name: string;
  message: string;
}

/** Lists every error as a link to its field; takes focus when shown (design-system §7.2). */
export function ErrorSummary({ errors, focusKey }: { errors: SummaryError[]; focusKey?: unknown }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (errors.length) ref.current?.focus();
    // focusKey changes on every submit attempt so focus returns each time.
  }, [errors.length, focusKey]);

  if (!errors.length) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
      className="rounded-lg border border-danger-200 bg-danger-50 p-4"
    >
      <h2 id="error-summary-title" className="font-semibold text-danger-700">
        There {errors.length === 1 ? 'is a problem' : `are ${errors.length} problems`}
      </h2>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {errors.map((e) => (
          <li key={e.name}>
            <a
              href={`#field-${e.name}`}
              className="text-danger-700 underline"
              onClick={(ev) => {
                ev.preventDefault();
                document.getElementById(`field-${e.name}`)?.focus();
              }}
            >
              {e.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
