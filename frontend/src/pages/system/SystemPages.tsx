import { Link } from 'react-router';
import { CircleAlert, SearchX, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { buttonVariants } from '@/components/ui/button';

function SystemPage({
  icon: Icon,
  title,
  body,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  return (
    <div className="mx-auto max-w-xl py-12 text-center">
      <Icon aria-hidden className="mx-auto mb-4 size-10 text-slate-500" />
      <PageHeader title={title} />
      <p className="text-base text-slate-700">{body}</p>
      <Link to="/" className={buttonVariants({ className: 'mt-6' })}>
        Go to dashboard
      </Link>
    </div>
  );
}

/**
 * Not found. Also used when a page is outside the user's role, matching the server's 404 (FR-063):
 * there is deliberately no separate "no access" wording that would reveal the page exists.
 */
export const NotFoundPage = () => (
  <SystemPage
    icon={SearchX}
    title="Page not found"
    body="We could not find that page or ticket. Check the link or reference number."
  />
);

export const ErrorPage = ({ requestId }: { requestId?: string }) => (
  <SystemPage
    icon={CircleAlert}
    title="Something went wrong"
    body={`Please try again in a moment.${requestId ? ` If it keeps happening, give support this reference: ${requestId}.` : ''}`}
  />
);

export const MaintenancePage = () => (
  <SystemPage
    icon={Wrench}
    title="iSUPPORT is under maintenance"
    body="We will be back shortly. Planned maintenance is announced in advance."
  />
);
