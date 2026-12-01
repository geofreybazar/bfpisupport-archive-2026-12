import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { formatManila } from '@isupport/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/common/FormField';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { ApiClientError, http } from '@/service/http';
import { ME_KEY } from '../session';
import { AuthLayout } from './AuthLayout';
import { PasswordInput } from './PasswordInput';
import { toSummary } from './form-errors';

type SignInResult = { mfaRequired: false } | { mfaRequired: true; challengeId: string };

function messageFor(error: unknown): string {
  if (!(error instanceof ApiClientError))
    return 'We could not reach iSUPPORT. Check your connection and try again.';
  switch (error.code) {
    case 'ACCOUNT_LOCKED': {
      const until = new Date(Date.now() + (error.retryAfterSeconds ?? 900) * 1000);
      return `This account is locked after too many attempts. Try again at ${formatManila(until)}, or ask your administrator to unlock it.`;
    }
    case 'RATE_LIMITED':
      return 'Too many attempts from this device. Wait a minute and try again.';
    case 'MFA_REQUIRED':
      return 'That code did not work. Enter the current code from your app.';
    case 'UNAUTHENTICATED':
      return 'Your sign-in expired. Enter your email and password again.';
    default:
      return 'The email or password is incorrect.';
  }
}

/** S01 / W8: sign in, then the MFA challenge for administrators who use it (FR-065, FR-065b). */
export function SignInPage() {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [useRecovery, setUseRecovery] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);

  // GuestOnly redirects to the page the user asked for once the session loads.
  const done = () => qc.invalidateQueries({ queryKey: ME_KEY });

  const fail = (fields: Record<string, string>) => {
    setErrors(fields);
    setAttempt((a) => a + 1);
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    const missing: Record<string, string> = {};
    if (!email.trim()) missing['email'] = 'Enter your official email.';
    if (!password) missing['password'] = 'Enter your password.';
    if (Object.keys(missing).length) return fail(missing);
    setBusy(true);
    try {
      const { data } = await http.post<SignInResult>('/auth/sign-in', {
        email: email.trim(),
        password,
      });
      if (data.mfaRequired) {
        setChallengeId(data.challengeId);
        setErrors({});
      } else {
        await done();
      }
    } catch (error) {
      fail({ email: messageFor(error) });
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return fail({ code: 'Enter the code.' });
    setBusy(true);
    try {
      await http.post('/auth/mfa/verify', { challengeId, code: code.trim() });
      await done();
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'UNAUTHENTICATED') setChallengeId(null);
      fail({ code: messageFor(error) });
    } finally {
      setBusy(false);
    }
  };

  if (challengeId) {
    return (
      <AuthLayout
        title="Enter your verification code"
        intro="Open your authenticator app and enter the 6-digit code."
      >
        <form noValidate onSubmit={submitCode} className="space-y-5">
          <ErrorSummary errors={toSummary(errors)} focusKey={attempt} />
          <FormField
            name="code"
            label={useRecovery ? 'Recovery code' : 'Code'}
            required
            error={errors['code']}
          >
            <Input
              autoComplete="one-time-code"
              inputMode={useRecovery ? 'text' : 'numeric'}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </FormField>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? 'Verifying…' : 'Verify'}
          </Button>
          <button
            type="button"
            className="text-navy-700 underline"
            onClick={() => setUseRecovery((r) => !r)}
          >
            {useRecovery ? 'Use a code from my app' : 'Lost your device? Use a recovery code'}
          </button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Sign in to iSUPPORT" intro="Bureau of Fire Protection">
      <form noValidate onSubmit={submitPassword} className="space-y-5">
        <ErrorSummary errors={toSummary(errors)} focusKey={attempt} />
        <FormField name="email" label="Official email" required error={errors['email']}>
          <Input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>
        <FormField name="password" label="Password" required error={errors['password']}>
          <PasswordInput
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormField>
        <div className="text-right">
          <Link to="/forgot-password" className="text-navy-700 underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <p className="text-slate-600">
          For BFP personnel. Accounts are created by your administrator.
        </p>
      </form>
    </AuthLayout>
  );
}
