import { cn } from '@/lib/cn';
import { ENGINE_META, type EngineId } from '@/lib/engines';

const MARK_SIZES = {
  sm: 'h-[18px] w-7 rounded-[5px] text-[8.5px]',
  md: 'h-[22px] w-8 rounded-md text-[9.5px]',
  lg: 'h-8 w-11 rounded-lg text-[11px]',
} as const;

export function EngineMark({
  engine,
  size = 'md',
  className,
}: {
  engine: EngineId;
  size?: keyof typeof MARK_SIZES;
  className?: string;
}) {
  const meta = ENGINE_META[engine];
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-mono font-semibold leading-none tracking-[0.04em]',
        MARK_SIZES[size],
        className,
      )}
      style={{ backgroundColor: meta.soft, color: meta.color }}
    >
      {meta.short}
    </span>
  );
}

export function EngineBadge({
  engine,
  size = 'md',
  showLabel = true,
  className,
}: {
  engine: EngineId;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}) {
  const meta = ENGINE_META[engine];
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)} title={meta.label}>
      <EngineMark engine={engine} size={size} />
      {showLabel ? (
        <span
          className={cn(
            'font-medium text-ink',
            size === 'sm' ? 'text-[11.5px]' : size === 'lg' ? 'text-[14px]' : 'text-[12.5px]',
          )}
        >
          {meta.label}
        </span>
      ) : null}
    </span>
  );
}
