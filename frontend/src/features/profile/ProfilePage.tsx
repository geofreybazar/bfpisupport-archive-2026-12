import type { ReactNode } from 'react';
import { ROLE_LABELS } from '@isupport/shared';
import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/common/PageHeader';
import { Time } from '@/components/common/Time';
import { useSession } from '@/features/auth/session';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { MfaEnrolDialog } from './MfaEnrolDialog';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[8rem_1fr]">
      <dt className="text-slate-600">{label}</dt>
      <dd className="text-slate-900">{children}</dd>
    </div>
  );
}

const card = 'space-y-4 rounded-lg border border-slate-200 bg-white p-5';

/** W9 My profile (S09): read-only details plus password and two-step verification (FR-065b, FR-066). */
export function ProfilePage() {
  const { data: me } = useSession();
  if (!me) return null;
  const name = [
    me.rankOrPosition,
    me.firstName,
    me.middleName ? `${me.middleName[0]}.` : '',
    me.lastName,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <PageHeader
        title="My profile"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'My profile' }]}
      />
      {me.mfaEnrollmentRequired && (
        <p role="alert" className="mb-4 rounded-lg border border-warning-200 bg-warning-50 p-4">
          Administrators must use two-step verification. Set it up below to continue.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="details-h" className={card}>
          <h2 id="details-h" className="text-lg font-semibold">
            Details
          </h2>
          <dl className="space-y-3">
            <Row label="Name">{name}</Row>
            <Row label="Office">{me.office.name}</Row>
            <Row label="Email">{me.email}</Row>
            <Row label="Contact">{me.contactNumber ?? '—'}</Row>
            <Row label="Roles">{me.roles.map((r) => ROLE_LABELS[r]).join(', ')}</Row>
          </dl>
          <p className="flex gap-2 text-slate-600">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            To correct these details, contact your administrator.
          </p>
        </section>

        <section aria-labelledby="security-h" className={card}>
          <h2 id="security-h" className="text-lg font-semibold">
            Security
          </h2>
          <dl className="space-y-4">
            <Row label="Password">
              <div className="space-y-2">
                <p>
                  {me.passwordChangedAt ? (
                    <>
                      Changed <Time value={me.passwordChangedAt} />
                    </>
                  ) : (
                    'Never changed'
                  )}
                </p>
                <ChangePasswordDialog />
              </div>
            </Row>
            <Row label="Two-step verification">
              {me.mfaEnabledAt ? (
                <p>
                  <span className="font-medium text-success-700">● On</span> since{' '}
                  <Time value={me.mfaEnabledAt} />
                </p>
              ) : (
                <div className="space-y-2">
                  <p>○ Off</p>
                  <MfaEnrolDialog
                    trigger={(start) => (
                      <Button size="sm" onClick={start}>
                        Set up
                      </Button>
                    )}
                  />
                </div>
              )}
            </Row>
          </dl>
        </section>
      </div>
    </>
  );
}
