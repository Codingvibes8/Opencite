import { Clock3, ExternalLink, Link2, Quote } from 'lucide-react';
import { SentimentChip } from '@/components/ui/Chips';
import { EngineBadge } from '@/components/ui/EngineBadge';
import { cn } from '@/lib/cn';
import type { EngineId } from '@/lib/engines';
import { formatCurrencyUsd, formatDateTimeUtc, formatLatency, safeHost, safePath, truncate } from '@/lib/format';
import { classifyCitationUrl } from '@/lib/highlight';
import type { RunDTO } from '@/lib/queries';
import { ResponseBody } from './ResponseBody';

export function RunMeta({ run }: { run: RunDTO }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] tabular-nums text-ink-3">
      <span className="inline-flex items-center gap-1">
        <Clock3 size={11} aria-hidden />
        {formatLatency(run.latencyMs)}
      </span>
      <span>{formatCurrencyUsd(run.tokenCost)}</span>
      <span>{run.rawResponse.length.toLocaleString('en-US')} chars</span>
    </div>
  );
}

export function MentionSummary({
  run,
  brandName,
}: {
  run: RunDTO;
  brandName: string;
}) {
  const primary = run.mentions.find((mention) => mention.isPrimaryBrand);
  const competitors = run.mentions.filter((mention) => !mention.isPrimaryBrand);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {primary ? (
        <>
          <span className="inline-flex items-center gap-1 rounded-full border border-accent/25 bg-accent-soft px-2 py-0.5 text-[11px] font-medium leading-5 text-accent-deep">
            <Quote size={10} aria-hidden />
            {brandName} mentioned
          </span>
          {primary.position !== null ? (
            <span className="inline-flex items-center rounded-full border border-line-strong bg-white px-2 py-0.5 font-mono text-[10.5px] font-semibold leading-5 tabular-nums text-ink">
              ranked #{primary.position}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-line-strong bg-paper px-2 py-0.5 font-mono text-[10.5px] leading-5 text-ink-3">
              unranked
            </span>
          )}
          <SentimentChip sentiment={primary.sentiment} />
        </>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-medium leading-5 text-ink-3">
          <span className="h-1.5 w-1.5 rounded-full bg-ink-3/60" aria-hidden />
          Not mentioned
        </span>
      )}

      {competitors.length > 0 ? (
        <>
          <span className="mx-0.5 h-3.5 w-px bg-line-strong" aria-hidden />
          {competitors.map((mention, index) => (
            <span
              key={`${mention.brandName}-${index}`}
              className="inline-flex items-center gap-1 rounded-full border border-blue/15 bg-blue-soft/70 px-2 py-0.5 text-[11px] font-medium leading-5 text-blue-deep"
            >
              {mention.brandName}
              {mention.position !== null ? (
                <span className="font-mono text-[10px] tabular-nums opacity-75">#{mention.position}</span>
              ) : null}
            </span>
          ))}
        </>
      ) : null}
    </div>
  );
}

export function CitationList({
  citations,
  brandNames,
  competitorNames,
  compact = false,
}: {
  citations: string[];
  brandNames: readonly string[];
  competitorNames: readonly string[];
  compact?: boolean;
}) {
  if (citations.length === 0) {
    return (
      <p className="flex items-center gap-1.5 text-[11.5px] text-ink-3">
        <Link2 size={12} aria-hidden />
        No URLs cited in this answer.
      </p>
    );
  }

  const unique = [...new Set(citations)];
  return (
    <ul className={cn('flex flex-col gap-1', compact && 'gap-0.5')}>
      {unique.map((url) => {
        const kind = classifyCitationUrl(url, { brandNames, competitorNames });
        const dotClass =
          kind === 'brand' ? 'bg-accent' : kind === 'competitor' ? 'bg-blue' : 'bg-ink-3/50';
        return (
          <li key={url} className="min-w-0">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="group inline-flex max-w-full items-center gap-2 rounded-md py-0.5 text-[12px] text-ink-2 transition hover:text-ink"
            >
              <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotClass)} aria-hidden />
              <span className="truncate">
                <span className="font-medium">{safeHost(url)}</span>
                <span className="font-mono text-[10.5px] text-ink-3">{safePath(url)}</span>
              </span>
              <ExternalLink
                size={10}
                className="shrink-0 text-ink-3 opacity-0 transition group-hover:opacity-100"
                aria-hidden
              />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export function RunCard({
  run,
  engine,
  brandName,
  brandNames,
  competitorNames,
}: {
  run: RunDTO;
  engine: EngineId;
  brandName: string;
  brandNames: readonly string[];
  competitorNames: readonly string[];
}) {
  const primary = run.mentions.find((mention) => mention.isPrimaryBrand);

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_1px_0_rgba(25,24,21,0.03),0_14px_28px_-24px_rgba(25,24,21,0.35)]">
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line bg-paper/50 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <EngineBadge engine={engine} size="lg" />
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-[11.5px] font-medium text-ink-2">
            {formatDateTimeUtc(run.executedAt)}
          </span>
          <RunMeta run={run} />
        </div>
      </header>

      <div className="flex flex-col gap-2 border-b border-line/70 px-4 py-3 sm:px-5">
        <MentionSummary run={run} brandName={brandName} />
        {primary?.snippet ? (
          <p className="border-l-2 border-accent/50 pl-2.5 text-[12px] italic leading-relaxed text-ink-2">
            “{truncate(primary.snippet, 190)}”
          </p>
        ) : null}
      </div>

      <div className="flex-1 px-4 py-4 sm:px-5">
        <ResponseBody text={run.rawResponse} brandNames={brandNames} competitorNames={competitorNames} />
      </div>

      <footer className="border-t border-line bg-paper/40 px-4 py-3.5 sm:px-5">
        <p className="mb-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
          Cited sources · {new Set(run.citations).size}
        </p>
        <CitationList
          citations={run.citations}
          brandNames={brandNames}
          competitorNames={competitorNames}
        />
      </footer>
    </article>
  );
}
