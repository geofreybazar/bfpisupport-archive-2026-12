import { passwordProblem } from '@isupport/shared';
import { ApiClientError } from '@/service/http';
import type { SummaryError } from '@/components/common/ErrorSummary';

/** Turns an API error into field errors plus a page-level message (never parses `message` to decide). */
export function errorsFrom(
  error: unknown,
  fallback: string,
): { fields: Record<string, string>; page?: string } {
  if (error instanceof ApiClientError && error.fields?.length) {
    return { fields: Object.fromEntries(error.fields.map((f) => [f.path, f.message])) };
  }
  return { fields: {}, page: error instanceof ApiClientError ? error.message : fallback };
}

export const toSummary = (fields: Record<string, string>): SummaryError[] =>
  Object.entries(fields).map(([name, message]) => ({ name, message }));

/** Client-side checks before submitting; returns field errors keyed by field name. */
export function checkNewPassword(value: string, confirm: string): Record<string, string> {
  const errors: Record<string, string> = {};
  const problem = passwordProblem(value);
  if (problem) errors['newPassword'] = problem;
  if (!confirm) errors['confirmPassword'] = 'Enter the new password again.';
  else if (confirm !== value) errors['confirmPassword'] = 'The two passwords do not match.';
  return errors;
}
