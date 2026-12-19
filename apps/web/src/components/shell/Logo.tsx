import { cn } from '@/lib/cn';

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_6px_rgba(226,81,42,0.35)]',
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-[62%] w-[62%]">
        <circle cx="12" cy="12" r="2.2" fill="currentColor" />
        <path d="M12 5.2a6.8 6.8 0 0 1 6.8 6.8" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        <path
          d="M12 18.8A6.8 6.8 0 0 1 5.2 12"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity=".55"
        />
        <path
          d="M12 1.8a10.2 10.2 0 0 1 10.2 10.2"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity=".8"
        />
        <path
          d="M12 22.2A10.2 10.2 0 0 1 1.8 12"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity=".35"
        />
      </svg>
    </span>
  );
}

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span
        className={cn(
          'text-[17px] font-semibold leading-none tracking-[-0.035em]',
          dark ? 'text-cream' : 'text-ink',
        )}
      >
        OpenCite
      </span>
    </span>
  );
}
