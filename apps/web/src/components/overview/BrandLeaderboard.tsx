import { cn } from '@/lib/cn';
import { formatNumber, formatPercent } from '@/lib/format';
import type { BrandLeaderboardRow } from '@/lib/metrics';

export function BrandLeaderboard({
  rows,
  colors,
}: {
  rows: BrandLeaderboardRow[];
  colors: Record<string, string>;
}) {
  return (
    <div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong bg-paper/50 px-4 py-8 text-center text-[13px] text-ink-3">
          Brand mentions will appear here after the first run.
        </p>
      ) : (
        <ol className="divide-y divide-line/80">
          {rows.map((row, index) => {
            const color = colors[row.name] ?? '#8c887c';
            return (
              <li key={row.name} className="py-3.5 first:pt-1 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-[10.5px] tabular-nums text-ink-3">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={cn(
                        'truncate text-[13px]',
                        row.isPrimary ? 'font-semibold text-ink' : 'text-ink-2',
                      )}
                      title={row.name}
                    >
                      {row.name}
                    </span>
                    {row.isPrimary ? (
                      <span className="shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-accent-deep">
                        You
                      </span>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-mono text-[13px] font-medium tabular-nums text-ink">
                    {formatPercent(row.shareOfVoice)}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-2">
                  <div
                    className="h-full origin-left animate-bar-grow rounded-full"
                    style={{
                      width: `${Math.max(Math.min(100, row.shareOfVoice), row.mentions > 0 ? 3 : 0)}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10.5px] tabular-nums text-ink-3">
                  <span>{formatNumber(row.mentions)} mentions</span>
                  <span>
                    {row.averagePosition !== null
                      ? `avg position ${row.averagePosition.toFixed(1)}`
                      : 'not ranked'}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
