import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { http } from '@/service/http';
import { AuthLayout } from './AuthLayout';
import { NewPasswordFields } from './NewPasswordFields';
import { checkNewPassword, errorsFrom, toSummary } from './form-errors';

/** W8 set or reset password, from the emailed link (also the first-time "set your password" link). */
export function ResetPasswordPage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [expired, setExpired] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const local = checkNewPassword(password, confirm);
    setAttempt((a) => a + 1);
    if (Object.keys(local).length) return setErrors(local);
    setBusy(true);
    try {
      await http.post('/auth/reset-password', { token, newPassword: password });
      void navigate('/sign-in', { replace: true, state: { passwordSet: true } });
    } catch (error) {
      const { fields, page } = errorsFrom(error, 'We could not save your password. Try again.');
      if (fields['token']) setExpired(true);
      else setErrors(page ? { newPassword: page } : fields);
    } finally {
      setBusy(false);
    }
  };

  if (expired) {
    return (
      <AuthLayout title="This link has expired">
        <p className="text-base text-slate-700">The link was already used or is too old.</p>
        <Link to="/forgot-password" className="mt-6 inline-block text-navy-700 underline">
          Request a new link
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Set a new password">
      <form noValidate onSubmit={submit} className="space-y-5">
        <ErrorSummary errors={toSummary(errors)} focusKey={attempt} />
        <NewPasswordFields
          value={password}
          confirm={confirm}
          onChange={setPassword}
          onConfirmChange={setConfirm}
          errors={errors}
        />
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </Button>
      </form>
    </AuthLayout>
  );
}
