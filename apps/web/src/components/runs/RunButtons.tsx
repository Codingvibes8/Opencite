'use client';

import { Loader2, Play, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useRunTrigger } from './RunTriggerProvider';

export function RunAllButton({
  label = 'Run all prompts',
  className,
}: {
  label?: string;
  className?: string;
}) {
  const { startRun, isRunning, job, phase } = useRunTrigger();

  const runningLabel =
    phase === 'starting' || !job || job.total === 0
      ? 'Starting run…'
      : `Running ${job.completed}/${job.total}…`;

  return (
    <button
      type="button"
      onClick={() => startRun()}
      disabled={isRunning}
      className={cn(
        'group inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-[13px] font-semibold text-white shadow-[0_10px_22px_-12px_rgba(226,81,42,0.9),inset_0_1px_0_rgba(255,255,255,0.22)] transition duration-150 hover:bg-[#cf4520] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-80',
        className,
      )}
    >
      {isRunning ? (
        <Loader2 size={15} className="animate-spin" aria-hidden />
      ) : (
        <Play size={13} fill="currentColor" aria-hidden className="transition-transform duration-150 group-hover:translate-x-0.5" />
      )}
      <span className="tabular-nums">{isRunning ? runningLabel : label}</span>
    </button>
  );
}

export function RunPromptButton({
  promptId,
  engineCount,
  promptCount = 1,
}: {
  promptId: string;
  engineCount: number;
  promptCount?: number;
}) {
  const { startRun, isRunning, isPromptRunning } = useRunTrigger();
  const running = isPromptRunning(promptId, engineCount);

  return (
    <button
      type="button"
      onClick={() => startRun({ promptIds: [promptId], promptCount })}
      disabled={isRunning}
      aria-label={running ? 'Running this prompt' : 'Run this prompt now'}
      title={
        running
          ? 'Running this prompt…'
          : isRunning
            ? 'A run is already in progress'
            : 'Run this prompt across its target engines'
      }
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-lg border transition duration-150 disabled:cursor-not-allowed',
        running
          ? 'border-accent/40 bg-accent-soft text-accent-deep'
          : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:bg-white hover:text-ink disabled:opacity-45',
      )}
    >
      {running ? (
        <Loader2 size={14} className="animate-spin" aria-hidden />
      ) : (
        <Play size={12} fill="currentColor" aria-hidden />
      )}
    </button>
  );
}

export function RunAllButtonGhost({ label = 'Run all' }: { label?: string }) {
  const { startRun, isRunning, job, phase } = useRunTrigger();
  const runningLabel =
    phase === 'starting' || !job || job.total === 0
      ? 'Starting…'
      : `Running ${job.completed}/${job.total}…`;

  return (
    <button
      type="button"
      onClick={() => startRun()}
      disabled={isRunning}
      className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 text-[12.5px] font-medium text-ink transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
    >
      {isRunning ? (
        <Loader2 size={14} className="animate-spin text-accent" aria-hidden />
      ) : (
        <RefreshCw size={13} aria-hidden />
      )}
      <span className="tabular-nums">{isRunning ? runningLabel : label}</span>
    </button>
  );
}
