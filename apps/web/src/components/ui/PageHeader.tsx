import type { ReactNode } from 'react';

export interface PageHeaderProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, actions }: PageHeaderProps) {
  return (
    <header className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ink-3">
          {eyebrow}
        </p>
        <h1 className="mt-2.5 text-[28px] font-semibold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[34px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-ink-2">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div> : null}
    </header>
  );
}

export const cardClass =
  'rounded-2xl border border-line bg-surface shadow-[0_1px_0_rgba(25,24,21,0.03),0_10px_28px_-22px_rgba(25,24,21,0.25)]';

export function SectionHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.15em] text-ink-3">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-ink">{title}</h2>
        {description ? <p className="mt-1 text-[13px] text-ink-2">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}
