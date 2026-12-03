import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/common/FormField';
import { http } from '@/service/http';
import { ME_KEY } from '@/features/auth/session';
import { errorsFrom } from '@/features/auth/pages/form-errors';

type Step = { n: 1; qr: string; secret: string } | { n: 2 } | { n: 3; codes: string[] };

/** W9 three-step MFA enrolment: scan, verify, save recovery codes (FR-065b). Codes are shown once. */
export function MfaEnrolDialog({ trigger }: { trigger: (start: () => void) => React.ReactNode }) {
  const qc = useQueryClient();
  const [step, setStep] = useState<Step | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const { data } = await http.post<{ otpauthUri: string; secretForManualEntry: string }>(
        '/auth/mfa/enroll',
      );
      setStep({
        n: 1,
        qr: await QRCode.toDataURL(data.otpauthUri),
        secret: data.secretForManualEntry,
      });
    } catch (e) {
      setError(errorsFrom(e, 'We could not start set-up. Try again.').page);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.replace(/\s/g, ''))) return setError('Enter the 6-digit code.');
    setBusy(true);
    try {
      const { data } = await http.post<{ recoveryCodes: string[] }>('/auth/mfa/activate', {
        code: code.replace(/\s/g, ''),
      });
      setError(undefined);
      setStep({ n: 3, codes: data.recoveryCodes });
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'That code did not work. Try the newest code.');
      setError(page ?? Object.values(fields)[0]);
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setStep(null);
    setCode('');
    setSaved(false);
    await qc.invalidateQueries({ queryKey: ME_KEY });
  };

  const codesText = step?.n === 3 ? step.codes.join('\n') : '';
  const download = () => {
    const url = URL.createObjectURL(new Blob([codesText + '\n'], { type: 'text/plain' }));
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: 'isupport-recovery-codes.txt',
    });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {trigger(() => void start())}
      {error && !step && (
        <p role="alert" className="text-danger-700">
          {error}
        </p>
      )}
      <Dialog
        open={!!step}
        // The recovery codes must not be lost by an accidental close.
        onOpenChange={(open) => !open && step?.n !== 3 && setStep(null)}
      >
        <DialogContent showCloseButton={step?.n !== 3} className="sm:max-w-lg">
          {step?.n === 1 && (
            <>
              <DialogHeader>
                <DialogTitle>Step 1 of 3: Scan this code</DialogTitle>
                <DialogDescription>
                  Scan it with an authenticator app such as Google Authenticator or Microsoft
                  Authenticator.
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap items-center gap-4">
                <img src={step.qr} alt="QR code for your authenticator app" className="size-40" />
                <div className="space-y-2">
                  <p className="text-slate-600">Can't scan? Enter this key:</p>
                  <code
                    className="block font-mono text-base tracking-wider break-all"
                    data-testid="mfa-secret"
                  >
                    {step.secret.replace(/(.{4})/g, '$1 ').trim()}
                  </code>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void navigator.clipboard?.writeText(step.secret)}
                  >
                    Copy key
                  </Button>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={() => setStep({ n: 2 })}>Next</Button>
              </DialogFooter>
            </>
          )}
          {step?.n === 2 && (
            <form noValidate onSubmit={verify} className="grid gap-6">
              <DialogHeader>
                <DialogTitle>Step 2 of 3: Enter the 6-digit code</DialogTitle>
                <DialogDescription>
                  Enter the code your authenticator app shows now.
                </DialogDescription>
              </DialogHeader>
              <FormField name="mfaCode" label="6-digit code" required error={error}>
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-40"
                />
              </FormField>
              <DialogFooter>
                <Button type="submit" disabled={busy}>
                  {busy ? 'Checking…' : 'Verify'}
                </Button>
              </DialogFooter>
            </form>
          )}
          {step?.n === 3 && (
            <>
              <DialogHeader>
                <DialogTitle>Step 3 of 3: Save your recovery codes</DialogTitle>
                <DialogDescription>
                  Use one of these if you lose your phone. Each works once. We will not show them
                  again.
                </DialogDescription>
              </DialogHeader>
              <ul
                aria-label="Recovery codes"
                className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono"
              >
                {step.codes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={download}>
                  Download
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void navigator.clipboard?.writeText(codesText)}
                >
                  Copy
                </Button>
              </div>
              <label className="flex items-center gap-2">
                <Checkbox checked={saved} onCheckedChange={(v) => setSaved(v)} />I saved them
              </label>
              <DialogFooter>
                <Button onClick={() => void finish()} disabled={!saved}>
                  Finish
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
