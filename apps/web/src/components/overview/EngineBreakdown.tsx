import { EngineBadge } from '@/components/ui/EngineBadge';
import { ENGINE_META } from '@/lib/engines';
import { formatNumber, formatPercent } from '@/lib/format';
import type { EngineBreakdownRow } from '@/lib/metrics';

export function EngineBreakdown({ rows }: { rows: EngineBreakdownRow[] }) {
  return (
    <ul className="divide-y divide-line/80">
      {rows.map((row) => {
        const meta = ENGINE_META[row.engine];
        const empty = row.runCount === 0;
        return (
          <li key={row.engine} className="py-3.5 first:pt-1 last:pb-0">
            <div className="flex items-center justify-between gap-3">
              <EngineBadge engine={row.engine} size="md" />
              <span className="font-mono text-[10.5px] tabular-nums text-ink-3">
                {formatNumber(row.runCount)} {row.runCount === 1 ? 'answer' : 'answers'}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-paper-2">
              <div
                className="h-full origin-left animate-bar-grow rounded-full"
                style={{
                  width: `${empty ? 0 : Math.max(Math.min(100, row.mentionCoverage), 3)}%`,
                  backgroundColor: meta.color,
                }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[10.5px] tabular-nums text-ink-3">
              <span>
                {empty ? 'No data yet' : `mentioned in ${formatPercent(row.mentionCoverage, 0)} of answers`}
              </span>
              <span>
                {row.averageRank !== null
                  ? `avg #${row.averageRank.toFixed(1)} · ${formatPercent(row.positiveRate, 0)} positive`
                  : empty
                    ? '—'
                    : 'not ranked'}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
