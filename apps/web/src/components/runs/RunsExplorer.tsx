'use client';

import { GitCompareArrows, Layers, Loader2, Play, Radar } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { IntentChip, MonoTag } from '@/components/ui/Chips';
import { EngineMark } from '@/components/ui/EngineBadge';
import { cardClass } from '@/components/ui/PageHeader';
import { cn } from '@/lib/cn';
import {
  ENGINE_IDS,
  ENGINE_META,
  SCHEDULE_META,
  type EngineId,
} from '@/lib/engines';
import { formatNumber, pluralize, truncate } from '@/lib/format';
import type { RunsPageData } from '@/lib/queries';
import { CompareView } from './CompareView';
import { RunCard } from './RunCard';
import { useRunTrigger } from './RunTriggerProvider';

type ViewMode = 'latest' | 'compare';

function PromptRunButton({ promptId, engineCount }: { promptId: string; engineCount: number }) {
  const { startRun, isRunning, isPromptRunning, phase } = useRunTrigger();
  const running = isPromptRunning(promptId, engineCount);

  return (
    <button
      type="button"
      onClick={() => startRun({ promptIds: [promptId], promptCount: 1 })}
      disabled={isRunning}
      className={cn(
        'group inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold transition duration-150 active:translate-y-px disabled:cursor-not-allowed',
        running
          ? 'border border-accent/40 bg-accent-soft text-accent-deep'
          : 'bg-accent text-white shadow-[0_10px_22px_-12px_rgba(226,81,42,0.9),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-[#cf4520] disabled:opacity-60',
      )}
    >
      {running || (isRunning && phase === 'starting') ? (
        <Loader2 size={15} className="animate-spin" aria-hidden />
      ) : (
        <Play size={13} fill="currentColor" aria-hidden className="transition-transform group-hover:translate-x-0.5" />
      )}
      {running ? 'Running this prompt…' : isRunning ? 'Run in progress…' : 'Run this prompt'}
    </button>
  );
}

function EmptyEngineCard({ engine, brandName }: { engine: EngineId; brandName: string }) {
  const meta = ENGINE_META[engine];
  return (
    <article className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/60 px-6 py-9 text-center">
      <EngineMark engine={engine} size="lg" />
      <p className="mt-3.5 text-[14px] font-semibold text-ink">No {meta.label} answer yet</p>
      <p className="mt-1 max-w-xs text-[12.5px] leading-relaxed text-ink-3">
        Run this prompt to query {meta.label} and see how it describes {brandName}. The worker needs{' '}
        <code className="rounded bg-paper-2 px-1 py-px font-mono text-[11px] text-ink-2">
          {meta.envVar}
        </code>{' '}
        to be set.
      </p>
    </article>
  );
}

export function RunsExplorer({ data }: { data: RunsPageData }) {
  const [view, setView] = useState<ViewMode>('latest');
  const { selectedPrompt, prompts, brandName, brandNames, competitorNames, runsByEngine } = data;

  const compareReadyCount = useMemo(
    () =>
      ENGINE_IDS.filter((engine) => (runsByEngine[engine]?.length ?? 0) >= 2).length,
    [runsByEngine],
  );

  const selectedRuns = useMemo(
    () => selectedPrompt?.engines ?? [],
    [selectedPrompt],
  );

  const visibleEngines = useMemo(() => {
    if (!selectedPrompt) return [];
    const withData = ENGINE_IDS.filter((engine) => (runsByEngine[engine]?.length ?? 0) > 0);
    return ENGINE_IDS.filter(
      (engine) => selectedPrompt.engines.includes(engine) || withData.includes(engine),
    );
  }, [selectedPrompt, runsByEngine]);

  if (!selectedPrompt) {
    return (
      <div className={cn(cardClass, 'flex flex-col items-center px-6 py-16 text-center')}>
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-deep">
          <Radar size={22} aria-hidden />
        </span>
        <h1 className="mt-5 text-[20px] font-semibold tracking-[-0.025em] text-ink">
          No prompts to inspect yet
        </h1>
        <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-ink-2">
          Create a tracked prompt first, run it, and every raw AI answer will show up here with
          mentions highlighted and diffs between runs.
        </p>
        <Link
          href="/prompts"
          className="mt-6 inline-flex h-10 items-center rounded-xl bg-accent px-4 text-[13px] font-semibold text-white transition hover:bg-[#cf4520]"
        >
          Go to prompts
        </Link>
      </div>
    );
  }

  const totalRuns = selectedPrompt.runCount;
  const hasRuns = visibleEngines.some((engine) => (runsByEngine[engine]?.length ?? 0) > 0);

  return (
    <div>
      <div className="mb-8">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ink-3">
          Runs &amp; diff
        </p>
        <h1 className="mt-2.5 text-[28px] font-semibold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[34px]">
          Read the answers. Catch the shifts.
        </h1>
        <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-ink-2">
          The exact responses ChatGPT, Perplexity, Gemini and Claude gave for each tracked prompt —
          brand and competitor mentions highlighted, cited URLs listed, and every change against the
          previous run laid out side by side.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Prompt rail */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <p className="mb-2.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.15em] text-ink-3">
            Tracked prompts · {prompts.length}
          </p>
          <nav aria-label="Choose a prompt" className="thin-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-2 lg:mx-0 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:px-0 lg:pb-0">
            {prompts.map((prompt) => {
              const active = prompt.id === selectedPrompt.id;
              return (
                <Link
                  key={prompt.id}
                  href={`/runs?prompt=${prompt.id}`}
                  scroll={false}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'group w-[240px] shrink-0 rounded-xl border px-3.5 py-3 text-left transition duration-150 lg:w-auto',
                    active
                      ? 'border-ink bg-ink text-cream shadow-[0_14px_28px_-18px_rgba(25,24,21,0.85)]'
                      : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-white',
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'font-mono text-[9.5px] font-medium uppercase tracking-[0.12em]',
                        active ? 'text-[#ffb89f]' : 'text-ink-3',
                      )}
                    >
                      {prompt.intent}
                    </span>
                    <span className="flex items-center gap-1">
                      {prompt.engines.map((engine) => (
                        <span
                          key={engine}
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: ENGINE_META[engine].color }}
                          title={ENGINE_META[engine].label}
                        />
                      ))}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'mt-1.5 line-clamp-2 text-[13px] font-medium leading-snug tracking-[-0.005em]',
                      active ? 'text-cream' : 'text-ink',
                    )}
                  >
                    {prompt.queryText}
                  </span>
                  <span
                    className={cn(
                      'mt-2 flex items-center justify-between font-mono text-[10px] tabular-nums',
                      active ? 'text-cream-2' : 'text-ink-3',
                    )}
                  >
                    <span>
                      {formatNumber(prompt.runCount)} {pluralize(prompt.runCount, 'run')}
                    </span>
                    <span>{prompt.lastRunLabel}</span>
                  </span>
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Main panel */}
        <section className="min-w-0" aria-label="Prompt responses">
          <div className={cn(cardClass, 'p-5 sm:p-6')}>
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <IntentChip intent={selectedPrompt.intent} />
                  <MonoTag>
                    {SCHEDULE_META[selectedPrompt.schedule]?.label ?? selectedPrompt.schedule}
                  </MonoTag>
                  <MonoTag>
                    {selectedPrompt.engines.length} {pluralize(selectedPrompt.engines.length, 'engine')}
                  </MonoTag>
                  <MonoTag>
                    {formatNumber(totalRuns)} stored {pluralize(totalRuns, 'run')}
                  </MonoTag>
                </div>
                <h2 className="mt-3 max-w-3xl text-[19px] font-semibold leading-snug tracking-[-0.02em] text-ink sm:text-[21px]">
                  “{selectedPrompt.queryText}”
                </h2>
                <p className="mt-2 text-[12px] text-ink-3">
                  Last run {selectedPrompt.lastRunLabel} · tracking {brandName}
                  {competitorNames.length > 0 ? ` against ${competitorNames.join(', ')}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                <PromptRunButton
                  promptId={selectedPrompt.id}
                  engineCount={selectedPrompt.engines.length}
                />
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div
                role="tablist"
                aria-label="Response view"
                className="inline-flex rounded-xl border border-line bg-paper p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'latest'}
                  onClick={() => setView('latest')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition',
                    view === 'latest'
                      ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(25,24,21,0.12),0_0_0_1px_var(--color-line)]'
                      : 'text-ink-2 hover:text-ink',
                  )}
                >
                  <Layers size={13} aria-hidden />
                  Latest answers
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'compare'}
                  onClick={() => setView('compare')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition',
                    view === 'compare'
                      ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(25,24,21,0.12),0_0_0_1px_var(--color-line)]'
                      : 'text-ink-2 hover:text-ink',
                  )}
                >
                  <GitCompareArrows size={13} aria-hidden />
                  Compare runs
                  {compareReadyCount > 0 ? (
                    <span className="rounded-full bg-accent-soft px-1.5 font-mono text-[10px] font-semibold tabular-nums text-accent-deep">
                      {compareReadyCount}
                    </span>
                  ) : null}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-accent-soft ring-1 ring-accent/30" aria-hidden />
                  {brandName}
                </span>
                {competitorNames.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] bg-blue-soft ring-1 ring-blue/25" aria-hidden />
                    Competitor
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-paper-2 ring-1 ring-line-strong" aria-hidden />
                  Cited URL
                </span>
              </div>
            </div>
          </div>

          {selectedRuns.length === 0 ? (
            <div className={cn(cardClass, 'mt-5 px-5 py-8 text-center text-[13.5px] text-ink-2')}>
              This prompt has no target engines selected. Edit it in{' '}
              <Link href="/prompts" className="font-medium text-accent-deep underline underline-offset-2">
                Prompts
              </Link>{' '}
              to pick at least one engine.
            </div>
          ) : view === 'latest' ? (
            <>
              {!hasRuns ? (
                <div className="mt-5 flex flex-col items-start gap-3 rounded-2xl border border-accent/25 bg-accent-soft/50 px-5 py-4 sm:flex-row sm:items-center">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
                    <Radar size={17} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-ink">No answers stored for this prompt yet</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-2">
                      Press “Run this prompt” to query {selectedPrompt.engines.map((engine) => ENGINE_META[engine].label).join(', ')}.
                      Engine keys without a BYOK value are skipped — add them to your <code className="rounded bg-white/70 px-1 font-mono text-[11px]">.env</code> to enable them.
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
                {visibleEngines.map((engine) => {
                  const run = runsByEngine[engine]?.[0];
                  if (!run) {
                    return <EmptyEngineCard key={engine} engine={engine} brandName={brandName} />;
                  }
                  return (
                    <RunCard
                      key={engine}
                      run={run}
                      engine={engine}
                      brandName={brandName}
                      brandNames={brandNames}
                      competitorNames={competitorNames}
                    />
                  );
                })}
              </div>
            </>
          ) : (
            <div className="mt-5">
              {compareReadyCount === 0 ? (
                <div className="mb-5 flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface px-5 py-4 sm:flex-row sm:items-center">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-soft text-blue-deep">
                    <GitCompareArrows size={17} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-ink">No engine has two runs to compare yet</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-2">
                      {hasRuns
                        ? 'This prompt has one stored answer per engine. Run it again (manually or on its cadence) and the word-level diff will appear here.'
                        : 'Run this prompt twice to unlock side-by-side diffs of every response.'}
                    </p>
                  </div>
                </div>
              ) : null}

              <CompareView
                engines={visibleEngines}
                runsByEngine={runsByEngine}
                brandName={brandName}
                brandNames={brandNames}
                competitorNames={competitorNames}
                engineOrder={ENGINE_IDS}
              />
            </div>
          )}

          <p className="mt-5 text-[12px] leading-relaxed text-ink-3">
            Showing {truncate(selectedPrompt.queryText, 70)} across{' '}
            {selectedRuns.length} {pluralize(selectedRuns.length, 'engine')}. Only the latest two
            responses per engine are kept in this view — earlier runs stay in the database and in{' '}
            <Link href="/reports" className="font-medium text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-ink">
              client report exports
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
