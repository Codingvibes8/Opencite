import Link from 'next/link';
import { LogoMark } from '@/components/shell/Logo';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-5 py-16">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-7 text-center shadow-[0_1px_0_rgba(25,24,21,0.03),0_24px_48px_-32px_rgba(25,24,21,0.4)]">
        <LogoMark className="mx-auto h-11 w-11 rounded-[14px]" />
        <p className="mt-5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-accent-deep">
          404 · Not found
        </p>
        <h1 className="mt-2 text-[24px] font-semibold tracking-[-0.03em] text-ink">
          This page doesn’t exist
        </h1>
        <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-2">
          The link may be mistyped, or the report slug is no longer in this workspace. Check the
          address, or head back to the dashboard.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-xl bg-ink px-4 text-[13px] font-semibold text-cream transition hover:bg-night-3"
          >
            Back to overview
          </Link>
          <Link
            href="/reports"
            className="inline-flex h-10 items-center rounded-xl border border-line-strong bg-surface px-4 text-[13px] font-medium text-ink transition hover:bg-white"
          >
            View client reports
          </Link>
        </div>
      </div>
    </div>
  );
}
