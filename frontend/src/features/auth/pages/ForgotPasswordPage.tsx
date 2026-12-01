import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { CircleCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/common/FormField';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { http } from '@/service/http';
import { AuthLayout } from './AuthLayout';
import { errorsFrom, toSummary } from './form-errors';

/** W8 forgot password: the confirmation is identical whether or not the account exists (FR-065a). */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return setErrors({ email: 'Enter your official email.' });
    setBusy(true);
    try {
      await http.post('/auth/forgot-password', { email: email.trim() });
      setSent(true);
    } catch (error) {
      const { fields, page } = errorsFrom(error, 'We could not send the link. Try again.');
      setErrors(page ? { email: page } : fields);
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthLayout title="Check your email">
        <p role="status" className="flex gap-2 text-base text-slate-700">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success-700" />
          If an account exists for that email, we have sent a link to set a new password. It works
          for 30 minutes.
        </p>
        <Link to="/sign-in" className="mt-6 inline-block text-navy-700 underline">
          Back to sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      intro="Enter your official email. If an account exists, we'll send a link valid for 30 minutes."
    >
      <form noValidate onSubmit={submit} className="space-y-5">
        <ErrorSummary errors={toSummary(errors)} />
        <FormField name="email" label="Official email" required error={errors['email']}>
          <Input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Sending…' : 'Send link'}
        </Button>
        <Link to="/sign-in" className="inline-block text-navy-700 underline">
          Back to sign in
        </Link>
      </form>
    </AuthLayout>
  );
}
