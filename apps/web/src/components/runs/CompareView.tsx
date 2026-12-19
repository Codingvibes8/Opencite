import { ArrowRight, Minus, Plus, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { SentimentChip } from '@/components/ui/Chips';
import { EngineBadge } from '@/components/ui/EngineBadge';
import { cn } from '@/lib/cn';
import { diffWords, type DiffToken } from '@/lib/diff';
import type { EngineId, Sentiment } from '@/lib/engines';
import { formatDateTimeUtc, truncate } from '@/lib/format';
import type { RunDTO } from '@/lib/queries';
import { CitationList } from './RunCard';

function primaryState(run: RunDTO): { mentioned: boolean; position: number | null; sentiment: Sentiment | null } {
  const primary = run.mentions.find((mention) => mention.isPrimaryBrand);
  if (!primary) return { mentioned: false, position: null, sentiment: null };
  return { mentioned: true, position: primary.position, sentiment: primary.sentiment };
}

interface ChangeChip {
  label: string;
  tone: 'good' | 'bad' | 'neutral';
}

function buildChangeChips(previous: RunDTO, latest: RunDTO): ChangeChip[] {
  const chips: ChangeChip[] = [];
  const a = primaryState(previous);
  const b = primaryState(latest);

  if (!a.mentioned && b.mentioned) {
    chips.push({
      label: b.position !== null ? `Mention gained · ranked #${b.position}` : 'Mention gained',
      tone: 'good',
    });
  } else if (a.mentioned && !b.mentioned) {
    chips.push({ label: 'Mention lost', tone: 'bad' });
  } else if (a.mentioned && b.mentioned) {
    if (a.position !== null && b.position !== null && a.position !== b.position) {
      chips.push({
        label: `Rank #${a.position} → #${b.position}`,
        tone: b.position < a.position ? 'good' : 'bad',
      });
    } else if (a.position === b.position) {
      chips.push({
        label: a.position !== null ? `Rank unchanged (#${a.position})` : 'Still unranked',
        tone: 'neutral',
      });
    }
    if (a.sentiment !== b.sentiment && a.sentiment && b.sentiment) {
      const tone =
        b.sentiment === 'positive' ? 'good' : b.sentiment === 'negative' ? 'bad' : 'neutral';
      chips.push({
        label: `Sentiment ${a.sentiment} → ${b.sentiment}`,
        tone,
      });
    }
  } else {
    chips.push({ label: 'Still not mentioned', tone: 'neutral' });
  }

  const prevCitations = new Set(previous.citations);
  const nextCitations = new Set(latest.citations);
  const addedSources = [...nextCitations].filter((url) => !prevCitations.has(url));
  const removedSources = [...prevCitations].filter((url) => !nextCitations.has(url));
  if (addedSources.length > 0) {
    chips.push({
      label: `+${addedSources.length} source${addedSources.length === 1 ? '' : 's'}`,
      tone: 'good',
    });
  }
  if (removedSources.length > 0) {
    chips.push({
      label: `−${removedSources.length} source${removedSources.length === 1 ? '' : 's'}`,
      tone: 'bad',
    });
  }
  if (addedSources.length === 0 && removedSources.length === 0 && prevCitations.size > 0) {
    chips.push({ label: 'Sources unchanged', tone: 'neutral' });
  }
  return chips;
}

function DiffText({ tokens, side }: { tokens: DiffToken[]; side: 'previous' | 'next' }) {
  return (
    <p className="whitespace-pre-wrap break-words text-[12.5px] leading-[1.72] text-ink-2">
      {tokens.map((token, index) => {
        if (side === 'previous' && token.type === 'removed') {
          return (
            <del
              key={index}
              className="rounded-[2px] bg-negative-soft px-0.5 text-negative-deep decoration-negative/50 decoration-1"
            >
              {token.text}
            </del>
          );
        }
        if (side === 'next' && token.type === 'added') {
          return (
            <ins
              key={index}
              className="rounded-[2px] bg-positive-soft px-0.5 font-medium text-positive-deep no-underline"
            >
              {token.text}
            </ins>
          );
        }
        return <span key={index}>{token.text}</span>;
      })}
    </p>
  );
}

function SidePanel({
  label,
  run,
  brandName,
  children,
  footer,
  accent,
}: {
  label: string;
  run: RunDTO;
  brandName: string;
  children: ReactNode;
  footer: ReactNode;
  accent: 'muted' | 'fresh';
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-t-xl border border-b-0 px-3.5 py-2.5',
          accent === 'fresh'
            ? 'border-positive/25 bg-positive-soft/45'
            : 'border-line bg-paper/70',
        )}
      >
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'font-mono text-[10px] font-semibold uppercase tracking-[0.14em]',
              accent === 'fresh' ? 'text-positive-deep' : 'text-ink-3',
            )}
          >
            {label}
          </span>
          <span className="text-[11px] text-ink-3">{formatDateTimeUtc(run.executedAt)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(() => {
            const state = primaryState(run);
            if (!state.mentioned) {
              return (
                <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[10.5px] font-medium leading-4 text-ink-3">
                  {truncate(brandName, 22)} not mentioned
                </span>
              );
            }
            return (
              <>
                {state.position !== null ? (
                  <span className="rounded-full border border-line-strong bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold leading-4 tabular-nums text-ink">
                    #{state.position}
                  </span>
                ) : null}
                {state.sentiment ? <SentimentChip sentiment={state.sentiment} /> : null}
              </>
            );
          })()}
        </div>
      </div>
      <div className="min-h-[180px] flex-1 rounded-b-xl border border-line bg-surface px-3.5 py-3.5">
        {children}
      </div>
      <div className="mt-2.5">{footer}</div>
    </div>
  );
}

function CitationDiff({
  previous,
  latest,
  brandNames,
  competitorNames,
}: {
  previous: RunDTO;
  latest: RunDTO;
  brandNames: readonly string[];
  competitorNames: readonly string[];
}) {
  const prev = new Set(previous.citations);
  const next = new Set(latest.citations);
  const added = [...next].filter((url) => !prev.has(url));
  const removed = [...prev].filter((url) => !next.has(url));

  if (added.length === 0 && removed.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong bg-paper/40 px-3.5 py-2.5 text-[12px] text-ink-3">
        Cited sources did not change between these two runs.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-positive/25 bg-positive-soft/40 px-3.5 py-3">
        <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.13em] text-positive-deep">
          <Plus size={11} strokeWidth={2.4} aria-hidden /> Newly cited · {added.length}
        </p>
        <div className="mt-2">
          {added.length > 0 ? (
            <CitationList citations={added} brandNames={brandNames} competitorNames={competitorNames} compact />
          ) : (
            <p className="text-[11.5px] text-ink-3">None</p>
          )}
        </div>
      </div>
      <div className="rounded-xl border border-negative/20 bg-negative-soft/40 px-3.5 py-3">
        <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.13em] text-negative-deep">
          <Minus size={11} strokeWidth={2.4} aria-hidden /> Dropped · {removed.length}
        </p>
        <div className="mt-2">
          {removed.length > 0 ? (
            <CitationList citations={removed} brandNames={brandNames} competitorNames={competitorNames} compact />
          ) : (
            <p className="text-[11.5px] text-ink-3">None</p>
          )}
        </div>
      </div>
    </div>
  );
}

function EngineDiff({
  engine,
  runs,
  brandName,
  brandNames,
  competitorNames,
}: {
  engine: EngineId;
  runs: RunDTO[];
  brandName: string;
  brandNames: readonly string[];
  competitorNames: readonly string[];
}) {
  const latest = runs[0];

  if (!latest) {
    return (
      <section className="rounded-2xl border border-dashed border-line-strong bg-surface/60 p-5">
        <EngineBadge engine={engine} size="lg" />
        <p className="mt-3 text-[13px] text-ink-3">No stored runs yet for this engine.</p>
      </section>
    );
  }

  const previous = runs[1];
  if (!previous) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <EngineBadge engine={engine} size="lg" />
          <span className="font-mono text-[10.5px] text-ink-3">
            Latest · {formatDateTimeUtc(latest.executedAt)}
          </span>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-dashed border-line-strong bg-paper/50 px-3.5 py-3 text-[12.5px] leading-relaxed text-ink-2">
          <Sparkles size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          Only one stored answer for {engine} on this prompt. Trigger the prompt again to unlock the
          side-by-side diff.
        </p>
      </section>
    );
  }

  const diff = diffWords(previous.rawResponse, latest.rawResponse);
  const chips = buildChangeChips(previous, latest);

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_1px_0_rgba(25,24,21,0.03),0_14px_28px_-24px_rgba(25,24,21,0.35)]">
      <header className="flex flex-col gap-3 border-b border-line bg-paper/50 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <EngineBadge engine={engine} size="lg" />
            <span className="rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-2">
              {runs.length} stored runs
            </span>
          </div>
          <span className="font-mono text-[10.5px] tabular-nums text-ink-3">
            +{diff.addedWords} / −{diff.removedWords} words changed
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip.label}
              className={cn(
                'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5',
                chip.tone === 'good'
                  ? 'border-positive/25 bg-positive-soft text-positive-deep'
                  : chip.tone === 'bad'
                    ? 'border-negative/25 bg-negative-soft text-negative-deep'
                    : 'border-line-strong bg-surface text-ink-2',
              )}
            >
              {chip.label}
            </span>
          ))}
        </div>
      </header>

      <div className="px-4 py-4 sm:px-5 sm:py-5">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <SidePanel
            label="Previous"
            run={previous}
            brandName={brandName}
            accent="muted"
            footer={
              <div>
                <p className="mb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.13em] text-ink-3">
                  Cited sources · {new Set(previous.citations).size}
                </p>
                <CitationList
                  citations={previous.citations}
                  brandNames={brandNames}
                  competitorNames={competitorNames}
                  compact
                />
              </div>
            }
          >
            <DiffText tokens={diff.previous} side="previous" />
          </SidePanel>

          <SidePanel
            label="Latest"
            run={latest}
            brandName={brandName}
            accent="fresh"
            footer={
              <div>
                <p className="mb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.13em] text-ink-3">
                  Cited sources · {new Set(latest.citations).size}
                </p>
                <CitationList
                  citations={latest.citations}
                  brandNames={brandNames}
                  competitorNames={competitorNames}
                  compact
                />
              </div>
            }
          >
            <DiffText tokens={diff.next} side="next" />
          </SidePanel>
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-2.5 flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.13em] text-ink-3">
            <ArrowRight size={11} aria-hidden />
            Source changes between runs
          </p>
          <CitationDiff
            previous={previous}
            latest={latest}
            brandNames={brandNames}
            competitorNames={competitorNames}
          />
        </div>
      </div>
    </section>
  );
}

export function CompareView({
  engines,
  runsByEngine,
  brandName,
  brandNames,
  competitorNames,
  engineOrder,
}: {
  engines: EngineId[];
  runsByEngine: Partial<Record<EngineId, RunDTO[]>>;
  brandName: string;
  brandNames: readonly string[];
  competitorNames: readonly string[];
  engineOrder: readonly EngineId[];
}) {
  const ordered = engineOrder.filter((engine) => engines.includes(engine));
  return (
    <div className="space-y-5">
      {ordered.map((engine) => (
        <EngineDiff
          key={engine}
          engine={engine}
          runs={runsByEngine[engine] ?? []}
          brandName={brandName}
          brandNames={brandNames}
          competitorNames={competitorNames}
        />
      ))}
    </div>
  );
}
