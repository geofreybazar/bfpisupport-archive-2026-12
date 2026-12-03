import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { FormField } from '@/components/common/FormField';
import { ErrorSummary } from '@/components/common/ErrorSummary';
import { http } from '@/service/http';
import { ME_KEY } from '@/features/auth/session';
import { NewPasswordFields } from '@/features/auth/pages/NewPasswordFields';
import { PasswordInput } from '@/features/auth/pages/PasswordInput';
import { checkNewPassword, errorsFrom, toSummary } from '@/features/auth/pages/form-errors';

/** W9 change password; the server ends every other session (R-05). */
export function ChangePasswordDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const reset = (next: boolean) => {
    setOpen(next);
    setCurrent('');
    setPassword('');
    setConfirm('');
    setErrors({});
  };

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
      reset(false);
      setDone(true);
    } catch (error) {
      const { fields, page } = errorsFrom(error, 'We could not change your password. Try again.');
      setErrors(page ? { currentPassword: page } : fields);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={reset}>
        <DialogTrigger
          render={<Button variant="secondary" size="sm" onClick={() => setDone(false)} />}
        >
          Change password
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
          </DialogHeader>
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
            <DialogFooter>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Change password'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {done && (
        <p role="status" className="text-success-700">
          Password changed. You were signed out of your other devices.
        </p>
      )}
    </>
  );
}
