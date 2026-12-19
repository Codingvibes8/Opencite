import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/cn';

function Sparkline({ values, tone }: { values: ReadonlyArray<number | null>; tone: 'accent' | 'ink' }) {
  const width = 108;
  const height = 38;
  const pad = 4;

  const points = values
    .map((value, index) => ({ index, value }))
    .filter((point): point is { index: number; value: number } =>
      point.value !== null && Number.isFinite(point.value),
    );

  if (points.length < 2) {
    return <div className="h-[38px] w-[108px]" aria-hidden />;
  }

  const min = Math.min(...points.map((point) => point.value));
  const max = Math.max(...points.map((point) => point.value));
  const span = max - min || 1;
  const stepX = (width - pad * 2) / Math.max(values.length - 1, 1);

  const coords = points.map((point) => {
    const x = pad + point.index * stepX;
    const y = height - pad - ((point.value - min) / span) * (height - pad * 2);
    return { x, y };
  });

  const line = coords
    .map((coord, index) => `${index === 0 ? 'M' : 'L'}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`)
    .join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  if (!first || !last) return null;

  const area = `${line} L${last.x.toFixed(1)} ${height - pad} L${first.x.toFixed(1)} ${height - pad} Z`;
  const stroke = tone === 'accent' ? '#e2512a' : '#55524a';
  const fill = tone === 'accent' ? 'rgba(226, 81, 42, 0.10)' : 'rgba(85, 82, 74, 0.08)';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-[38px] w-[108px] shrink-0 overflow-visible"
      role="img"
      aria-label="Daily trend over the last 14 days"
    >
      <path d={area} fill={fill} />
      <path d={line} fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="2.6" fill={stroke} stroke="#fbfaf7" strokeWidth="1.6" />
    </svg>
  );
}

export interface KpiCardProps {
  label: string;
  value: string;
  deltaText: string | null;
  deltaTone: 'good' | 'bad' | 'neutral';
  deltaNote: string;
  hint: string;
  spark: ReadonlyArray<number | null>;
  tone?: 'accent' | 'ink';
}

export function KpiCard({
  label,
  value,
  deltaText,
  deltaTone,
  deltaNote,
  hint,
  spark,
  tone = 'ink',
}: KpiCardProps) {
  const direction = deltaText?.trim().startsWith('+')
    ? 'up'
    : deltaText?.trim().startsWith('−') || deltaText?.trim().startsWith('-')
      ? 'down'
      : 'flat';

  const toneClass =
    deltaTone === 'good'
      ? 'bg-positive-soft text-positive-deep'
      : deltaTone === 'bad'
        ? 'bg-negative-soft text-negative-deep'
        : 'bg-paper-2 text-ink-2';

  const Arrow = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus;

  return (
    <article className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_0_rgba(25,24,21,0.03),0_14px_28px_-24px_rgba(25,24,21,0.35)]">
      <div className="flex items-start justify-between gap-2">
        <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.15em] text-ink-3">
          {label}
        </p>
        {deltaText !== null ? (
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums',
              toneClass,
            )}
          >
            <Arrow size={11} strokeWidth={2.4} aria-hidden />
            {deltaText}
          </span>
        ) : null}
      </div>

      <div className="mt-3.5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[36px] font-semibold leading-none tracking-[-0.045em] text-ink tabular-nums xl:text-[40px]">
            {value}
          </p>
          <p className="mt-3 text-[12px] text-ink-2">
            {deltaText !== null ? (
              <>
                <span className="font-medium text-ink">vs prior 7 days</span>
              </>
            ) : (
              deltaNote
            )}
          </p>
        </div>
        <Sparkline values={spark} tone={tone} />
      </div>

      <p className="mt-4 border-t border-line/80 pt-3 text-[11.5px] leading-snug text-ink-3">{hint}</p>
    </article>
  );
}
