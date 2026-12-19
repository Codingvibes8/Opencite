import { ExternalLink } from 'lucide-react';
import { formatNumber, formatPercent, safePath } from '@/lib/format';
import { SOURCE_CATEGORY_META, type CitationSourceRow } from '@/lib/metrics';

const MAX_VISIBLE = 8;

export function CitationSourcesTable({
  sources,
  totalCitations,
  uniqueDomains,
}: {
  sources: CitationSourceRow[];
  totalCitations: number;
  uniqueDomains: number;
}) {
  const visible = sources.slice(0, MAX_VISIBLE);
  const remaining = sources.length - visible.length;

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <span className="rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[10.5px] tabular-nums text-ink-2">
          {uniqueDomains} {uniqueDomains === 1 ? 'domain' : 'domains'}
        </span>
        <span className="rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[10.5px] tabular-nums text-ink-2">
          {formatNumber(totalCitations)} citations
        </span>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong bg-paper/50 px-4 py-10 text-center text-[13px] text-ink-3">
          No cited URLs were captured in this window yet.
        </p>
      ) : (
        <div className="-mx-2 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left">
            <thead>
              <tr>
                <th className="px-2 pb-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.13em] text-ink-3">
                  Source
                </th>
                <th className="px-2 pb-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.13em] text-ink-3">
                  Type
                </th>
                <th className="px-2 pb-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.13em] text-ink-3">
                  Citations
                </th>
                <th className="w-[132px] px-2 pb-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.13em] text-ink-3">
                  Share
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((source) => {
                const meta = SOURCE_CATEGORY_META[source.category];
                return (
                  <tr
                    key={source.host}
                    className="border-t border-line/80 transition-colors hover:bg-white/60"
                  >
                    <td className="px-2 py-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-paper font-mono text-[12px] font-semibold uppercase text-ink-2"
                          aria-hidden
                        >
                          {source.host.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <a
                            href={source.topUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group inline-flex max-w-[300px] items-center gap-1 text-[13px] font-medium text-ink transition-colors hover:text-accent-deep"
                          >
                            <span className="truncate">{source.host}</span>
                            <ExternalLink
                              size={11}
                              className="shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100"
                              aria-hidden
                            />
                          </a>
                          <p className="max-w-[300px] truncate font-mono text-[11px] text-ink-3">
                            {safePath(source.topUrl)}
                            {source.uniqueUrls > 1 ? ` · +${source.uniqueUrls - 1} more` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-medium leading-4 ${meta.chipClass}`}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-2 py-3 text-right font-mono text-[12.5px] tabular-nums text-ink">
                      {formatNumber(source.citations)}
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-2">
                          <div
                            className="h-full origin-left animate-bar-grow rounded-full bg-ink"
                            style={{ width: `${Math.max(Math.min(100, source.share), 3)}%` }}
                          />
                        </div>
                        <span className="w-11 text-right font-mono text-[11.5px] tabular-nums text-ink-2">
                          {formatPercent(source.share)}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {remaining > 0 ? (
            <p className="px-2 pt-3 font-mono text-[10.5px] uppercase tracking-[0.1em] text-ink-3">
              + {remaining} more {remaining === 1 ? 'domain' : 'domains'} cited
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
