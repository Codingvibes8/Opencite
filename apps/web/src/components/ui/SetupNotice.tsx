import { Database, TerminalSquare } from 'lucide-react';
import { LogoMark } from '@/components/shell/Logo';

function CommandLine({ children }: { children: string }) {
  return (
    <code className="flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 font-mono text-[12.5px] text-ink">
      <span className="select-none text-accent" aria-hidden>
        $
      </span>
      <span className="overflow-x-auto whitespace-nowrap">{children}</span>
    </code>
  );
}

export function SetupNotice({
  variant = 'empty',
  detail,
}: {
  variant?: 'empty' | 'error';
  detail?: string;
}) {
  const isError = variant === 'error';
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center text-center">
      <LogoMark className="h-11 w-11 rounded-[14px]" />
      <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.16em] text-accent-deep">
        {isError ? 'Database connection failed' : 'Almost there'}
      </p>
      <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-ink">
        {isError ? 'OpenCite can’t reach its database' : 'Your workspace is empty'}
      </h1>
      <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-ink-2">
        {isError
          ? 'Check DATABASE_URL in your .env, make sure Postgres is running, and apply the migrations. Then reload this page.'
          : 'Apply migrations and load the demo workspace (Northstar Studio with 14 days of AI answers across four engines) to explore the dashboard.'}
      </p>

      <div className="mt-7 w-full space-y-2 text-left">
        <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-3">
          <TerminalSquare size={13} aria-hidden />
          From the repository root
        </p>
        <CommandLine>cp .env.example .env</CommandLine>
        <CommandLine>pnpm db:migrate</CommandLine>
        <CommandLine>pnpm db:seed</CommandLine>
        <CommandLine>pnpm dev</CommandLine>
        <p className="flex items-center gap-2 pt-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-3">
          <Database size={13} aria-hidden />
          Or with Docker
        </p>
        <CommandLine>docker compose up -d</CommandLine>
        <CommandLine>docker compose exec web pnpm db:seed</CommandLine>
      </div>

      {isError && detail ? (
        <p className="mt-6 w-full break-words rounded-lg border border-negative/20 bg-negative-soft px-3 py-2 font-mono text-[11px] leading-relaxed text-negative-deep">
          {detail}
        </p>
      ) : null}
    </div>
  );
}

export function errorSummary(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
