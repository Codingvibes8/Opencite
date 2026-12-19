'use client';

import { CircleAlert, CircleCheck, Loader2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import { ENGINE_META } from '@/lib/engines';
import { truncate } from '@/lib/format';
import type { RunJob } from '@/lib/run-types';

type Phase = 'idle' | 'starting' | 'polling';

interface RunRequestState {
  /** null means "all prompts". */
  promptIds: string[] | null;
  promptCount: number | null;
}

interface RunTriggerValue {
  job: RunJob | null;
  phase: Phase;
  isRunning: boolean;
  starting: boolean;
  /** True while the given prompt's engines are still being processed by the active job. */
  isPromptRunning: (promptId: string, engineCount: number) => boolean;
  startRun: (options?: { promptIds?: string[]; promptCount?: number }) => void;
  dismiss: () => void;
}

const RunTriggerContext = createContext<RunTriggerValue | null>(null);

const POLL_INTERVAL_MS = 900;

function describeScope(request: RunRequestState | null): string {
  if (!request) return 'Run';
  if (request.promptIds === null) return 'Running all prompts';
  const count = request.promptCount ?? request.promptIds.length;
  return count === 1 ? 'Running 1 prompt' : `Running ${count} prompts`;
}

export function RunTriggerProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [job, setJob] = useState<RunJob | null>(null);
  const [request, setRequest] = useState<RunRequestState | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const phaseRef = useRef<Phase>('idle');
  const refreshedJobId = useRef<string | null>(null);

  const setPhaseSafe = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const startRun = useCallback(
    async (options?: { promptIds?: string[]; promptCount?: number }) => {
      if (phaseRef.current !== 'idle') return;

      const ids = options?.promptIds && options.promptIds.length > 0 ? options.promptIds : null;
      setPhaseSafe('starting');
      setError(null);
      setJob(null);
      setRequest({
        promptIds: ids,
        promptCount: ids ? (options?.promptCount ?? ids.length) : null,
      });

      try {
        const response = await fetch('/api/runs/trigger', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ids ? { promptIds: ids } : {}),
        });
        const data = (await response.json().catch(() => null)) as
          | { job?: RunJob; error?: string }
          | null;

        if (!response.ok || !data?.job) {
          setPhaseSafe('idle');
          setError(
            data?.error ??
              'The run could not be started. Check that the worker is running and try again.',
          );
          return;
        }

        setJob(data.job);
        setPhaseSafe(data.job.status === 'running' ? 'polling' : 'idle');
      } catch {
        setPhaseSafe('idle');
        setError('Network error — could not reach the OpenCite server. Is it still running?');
      }
    },
    [setPhaseSafe],
  );

  // Poll the worker job until it reaches a terminal state.
  useEffect(() => {
    if (phase !== 'polling' || !job || job.status !== 'running') return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/runs/trigger?jobId=${encodeURIComponent(job.id)}`, {
          cache: 'no-store',
        });
        const data = (await response.json().catch(() => null)) as
          | { job?: RunJob; error?: string }
          | null;
        if (cancelled) return;

        if (!response.ok || !data?.job) {
          setPhaseSafe('idle');
          setError(data?.error ?? 'Lost contact with the worker while the run was in progress.');
          return;
        }
        setJob(data.job);
      } catch {
        if (cancelled) return;
        setPhaseSafe('idle');
        setError('Lost contact with the OpenCite server while the run was in progress.');
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phase, job, setPhaseSafe]);

  // When the job finishes: refresh server data and auto-dismiss the toast.
  useEffect(() => {
    if (phase !== 'polling' || !job || job.status === 'running') return undefined;

    setPhaseSafe('idle');
    if (refreshedJobId.current !== job.id) {
      refreshedJobId.current = job.id;
      router.refresh();
    }

    const hasIssues = job.failed > 0 || job.skipped > 0 || job.partial > 0 || job.error !== null;
    const timer = setTimeout(
      () => setJob((current) => (current && current.id === job.id ? null : current)),
      hasIssues ? 16_000 : 7_000,
    );
    return () => clearTimeout(timer);
  }, [phase, job, router, setPhaseSafe]);

  const dismiss = useCallback(() => {
    if (phaseRef.current !== 'idle') return;
    setJob(null);
    setError(null);
  }, []);

  const isPromptRunning = useCallback(
    (promptId: string, engineCount: number) => {
      if (!job || job.status !== 'running') return false;
      if (request?.promptIds && !request.promptIds.includes(promptId)) return false;
      const finished = job.results.filter((result) => result.promptId === promptId).length;
      return finished < engineCount;
    },
    [job, request],
  );

  const value = useMemo<RunTriggerValue>(
    () => ({
      job,
      phase,
      isRunning: phase !== 'idle' || job?.status === 'running',
      starting: phase === 'starting',
      isPromptRunning,
      startRun: (options) => void startRun(options),
      dismiss,
    }),
    [dismiss, isPromptRunning, job, phase, startRun],
  );

  return (
    <RunTriggerContext.Provider value={value}>
      {children}
      <RunToast job={job} phase={phase} request={request} error={error} onDismiss={dismiss} />
    </RunTriggerContext.Provider>
  );
}

export function useRunTrigger(): RunTriggerValue {
  const context = useContext(RunTriggerContext);
  if (!context) {
    throw new Error('useRunTrigger must be used inside <RunTriggerProvider>.');
  }
  return context;
}

function RunToast({
  job,
  phase,
  request,
  error,
  onDismiss,
}: {
  job: RunJob | null;
  phase: Phase;
  request: RunRequestState | null;
  error: string | null;
  onDismiss: () => void;
}) {
  if (error) {
    return (
      <div
        role="alert"
        className="fixed bottom-4 right-4 z-[70] w-[min(400px,calc(100vw-2rem))] animate-toast-in rounded-2xl border border-negative/25 bg-surface p-4 shadow-[0_24px_60px_-20px_rgba(25,24,21,0.45)]"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-negative-soft text-negative">
            <CircleAlert size={16} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold text-ink">Run couldn’t start</p>
            <p className="mt-1 break-words text-[12.5px] leading-relaxed text-ink-2">{error}</p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="rounded-md p-1 text-ink-3 transition hover:bg-paper-2 hover:text-ink"
          >
            <X size={15} aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (!job) return null;

  const running = job.status === 'running';
  const issues = job.failed + job.skipped + job.partial;
  const errors = [...new Set(job.results.filter((r) => r.error).map((r) => r.error as string))].slice(0, 2);
  const percent = job.total > 0 ? Math.round((job.completed / job.total) * 100) : 0;

  if (running) {
    const current = job.current[0];
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[70] w-[min(400px,calc(100vw-2rem))] animate-toast-in overflow-hidden rounded-2xl border border-white/10 bg-night p-4 text-cream shadow-[0_28px_70px_-18px_rgba(0,0,0,0.65)]"
      >
        <div className="flex items-center gap-2.5">
          <Loader2 size={16} className="animate-spin text-accent" aria-hidden />
          <p className="text-[13.5px] font-semibold tracking-[-0.01em]">
            {phase === 'starting' ? 'Starting run…' : describeScope(request)}
          </p>
          <span className="ml-auto font-mono text-[11px] tabular-nums text-cream-2">
            {job.total > 0 ? `${job.completed}/${job.total}` : 'planning'}
          </span>
        </div>

        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className={cn(
              'h-full rounded-full bg-accent transition-[width] duration-500 ease-out',
              job.total === 0 && 'animate-pulse',
            )}
            style={{ width: job.total > 0 ? `${Math.max(percent, 4)}%` : '28%' }}
          />
        </div>

        <p className="mt-3 truncate text-[12px] text-cream-2">
          {current ? (
            <>
              <span className="font-medium text-cream">{ENGINE_META[current.engine]?.label ?? current.engine}</span>
              {' · '}
              {truncate(current.queryText, 52)}
              {job.current.length > 1 ? ` · +${job.current.length - 1} more` : ''}
            </>
          ) : job.total === 0 ? (
            'Finding due prompts…'
          ) : (
            'Finishing up…'
          )}
        </p>

        {job.completed > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10.5px] tabular-nums">
            <span className="rounded-md bg-positive/20 px-1.5 py-0.5 text-[#8ee0bf]">
              {job.succeeded} ok
            </span>
            {job.partial > 0 ? (
              <span className="rounded-md bg-gold/25 px-1.5 py-0.5 text-[#f2c879]">{job.partial} partial</span>
            ) : null}
            {job.skipped > 0 ? (
              <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-cream-2">{job.skipped} skipped</span>
            ) : null}
            {job.failed > 0 ? (
              <span className="rounded-md bg-negative/30 px-1.5 py-0.5 text-[#ffb3aa]">{job.failed} failed</span>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[70] w-[min(400px,calc(100vw-2rem))] animate-toast-in rounded-2xl border border-line-strong bg-surface p-4 shadow-[0_24px_60px_-20px_rgba(25,24,21,0.45)]"
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
            job.status === 'failed'
              ? 'bg-negative-soft text-negative'
              : issues > 0
                ? 'bg-gold-soft text-gold'
                : 'bg-positive-soft text-positive',
          )}
        >
          {job.status === 'failed' || issues > 0 ? (
            <CircleAlert size={16} aria-hidden />
          ) : (
            <CircleCheck size={16} aria-hidden />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold text-ink">
            {job.status === 'failed'
              ? 'Run failed'
              : job.total === 0
                ? 'Nothing was due'
                : 'Run complete'}
          </p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-2">
            {job.status === 'failed'
              ? (job.error ?? 'The worker hit an unexpected error.')
              : job.total === 0
                ? 'Every prompt already ran inside its cadence window.'
                : [
                    `${job.succeeded} of ${job.total} ${job.total === 1 ? 'engine call' : 'engine calls'} completed`,
                    job.partial > 0 ? `${job.partial} saved without parsed mentions` : null,
                    job.skipped > 0 ? `${job.skipped} skipped` : null,
                    job.failed > 0 ? `${job.failed} failed` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
          </p>
          {errors.length > 0 && job.status !== 'failed' ? (
            <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-ink-3">{errors[0]}</p>
          ) : null}
          {job.status !== 'failed' && job.total > 0 ? (
            <Link
              href="/runs"
              onClick={onDismiss}
              className="mt-2 inline-flex text-[12px] font-medium text-accent-deep underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
            >
              Inspect responses in Runs &amp; diff
            </Link>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-md p-1 text-ink-3 transition hover:bg-paper-2 hover:text-ink"
        >
          <X size={15} aria-hidden />
        </button>
      </div>
    </div>
  );
}
