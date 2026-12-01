import { useEffect, useRef, type ReactNode } from 'react';

/** W8: unauthenticated pages — navy header with the brand rule, a centred card, no navigation. */
export function AuthLayout({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${title} · BFP iSUPPORT`;
    heading.current?.focus({ preventScroll: true });
  }, [title]);

  return (
    <div className="min-h-dvh">
      <header className="border-b-[3px] border-brand-red bg-navy-900 text-white">
        <div className="flex h-14 items-center gap-2 px-4 font-bold tracking-tight">
          <span aria-hidden className="size-6 rounded-full border-2 border-brand-gold" />
          iSUPPORT
        </div>
      </header>
      <main className="flex justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-2xl font-bold text-slate-900 outline-none"
          >
            {title}
          </h1>
          {intro && <div className="mt-1 text-slate-600">{intro}</div>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
