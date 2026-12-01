import { PASSWORD_MIN_LENGTH, passwordProblem } from '@isupport/shared';
import { Check, X } from 'lucide-react';
import { FormField } from '@/components/common/FormField';
import { PasswordInput } from './PasswordInput';

interface Props {
  value: string;
  confirm: string;
  onChange: (v: string) => void;
  onConfirmChange: (v: string) => void;
  errors: Record<string, string>;
}

/** New password + confirmation with live policy hints (W8, FR-065). The server re-checks everything. */
export function NewPasswordFields({ value, confirm, onChange, onConfirmChange, errors }: Props) {
  const rules = [
    {
      ok: value.length >= PASSWORD_MIN_LENGTH,
      label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    },
    {
      ok: value.length >= PASSWORD_MIN_LENGTH && !passwordProblem(value)?.includes('common'),
      label: 'Not a common password',
    },
  ];
  return (
    <>
      <FormField
        name="newPassword"
        label="New password"
        required
        hint="Tip: a few unrelated words work well."
        error={errors['newPassword']}
      >
        <PasswordInput
          autoComplete="new-password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </FormField>
      <ul className="-mt-2 space-y-1" aria-label="Password requirements">
        {rules.map((r) => (
          <li
            key={r.label}
            className={
              r.ok
                ? 'flex items-center gap-1.5 text-success-700'
                : 'flex items-center gap-1.5 text-slate-600'
            }
          >
            {r.ok ? <Check aria-hidden className="size-4" /> : <X aria-hidden className="size-4" />}
            {r.label}
            <span className="sr-only">{r.ok ? ' (met)' : ' (not met yet)'}</span>
          </li>
        ))}
      </ul>
      <FormField
        name="confirmPassword"
        label="Confirm new password"
        required
        error={errors['confirmPassword']}
      >
        <PasswordInput
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => onConfirmChange(e.target.value)}
        />
      </FormField>
    </>
  );
}
