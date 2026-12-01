import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/common/FormField';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { http } from '@/service/http';
import { ME_KEY } from '../session';
import { AuthLayout } from './AuthLayout';
import { NewPasswordFields } from './NewPasswordFields';
import { PasswordInput } from './PasswordInput';
import { checkNewPassword, errorsFrom, toSummary } from './form-errors';

/** W8 forced change at first sign-in or after an administrator reset (FR-065). Navigation is hidden. */
export function ChangePasswordPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const local = {
      ...(current ? {} : { currentPassword: 'Enter your current password.' }),
      ...checkNewPassword(password, confirm),
    };
    setAttempt((a) => a + 1);
    if (Object.keys(local).length) return setErrors(local);
    setBusy(true);
    try {
      await http.post('/auth/change-password', { currentPassword: current, newPassword: password });
      await qc.invalidateQueries({ queryKey: ME_KEY });
      void navigate('/', { replace: true });
    } catch (error) {
      const { fields, page } = errorsFrom(error, 'We could not change your password. Try again.');
      setErrors(page ? { currentPassword: page } : fields);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Choose a new password"
      intro="You need to choose a new password before you continue."
    >
      <form noValidate onSubmit={submit} className="space-y-5">
        <ErrorSummary errors={toSummary(errors)} focusKey={attempt} />
        <FormField
          name="currentPassword"
          label="Current password"
          required
          error={errors['currentPassword']}
        >
          <PasswordInput
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </FormField>
        <NewPasswordFields
          value={password}
          confirm={confirm}
          onChange={setPassword}
          onConfirmChange={setConfirm}
          errors={errors}
        />
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Saving…' : 'Save and continue'}
        </Button>
      </form>
    </AuthLayout>
  );
}
