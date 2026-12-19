import { randomUUID } from 'node:crypto';
import type { Database } from '@opencite/db';
import { planRunTargets, type PlannedTarget } from './planner';
import { executeRunTargets, type RunJobDeps } from './run-job';
import type { RunJob, RunJobResult, RunMode } from './types';

export interface StartRunOptions {
  mode: RunMode;
  promptIds?: string[];
  brandId?: string;
}

export interface JobManagerOptions {
  db: Database;
  deps: Omit<RunJobDeps, 'db' | 'concurrency'>;
  concurrency?: number;
  /** How many finished jobs to keep in memory for status polling. */
  maxRemembered?: number;
  now?: () => Date;
}

export interface StartRunResult {
  job: RunJob;
  /** False when an identical active job was already running and the new request attached to it. */
  started: boolean;
  /** Resolves when the job reaches a terminal state. */
  done: Promise<RunJob>;
}

/**
 * Owns the in-memory job registry. Only one run executes at a time so the worker
 * never double-spends provider credits or trips provider rate limits.
 */
export class JobManager {
  private readonly jobs = new Map<string, RunJob>();
  private readonly waiters = new Map<string, Array<(job: RunJob) => void>>();
  private activeId: string | null = null;
  private readonly db: Database;
  private readonly deps: Omit<RunJobDeps, 'db' | 'concurrency'>;
  private readonly concurrency: number | undefined;
  private readonly maxRemembered: number;
  private readonly now: () => Date;

  constructor(options: JobManagerOptions) {
    this.db = options.db;
    this.deps = options.deps;
    this.concurrency = options.concurrency;
    this.maxRemembered = options.maxRemembered ?? 25;
    this.now = options.now ?? (() => new Date());
  }

  get activeJobId(): string | null {
    return this.activeId;
  }

  isRunning(): boolean {
    return this.activeId !== null;
  }

  getJob(id: string): RunJob | null {
    return this.jobs.get(id) ?? null;
  }

  listJobs(): RunJob[] {
    return [...this.jobs.values()].reverse();
  }

  /**
   * Start planning + executing a run in the background. Returns immediately with
   * the job snapshot so HTTP clients can poll GET /jobs/:id.
   */
  start(options: StartRunOptions): StartRunResult {
    if (this.activeId) {
      const active = this.jobs.get(this.activeId);
      if (active) {
        return { job: active, started: false, done: this.waitFor(active.id) };
      }
    }

    const job: RunJob = {
      id: randomUUID(),
      mode: options.mode,
      status: 'running',
      total: 0,
      completed: 0,
      succeeded: 0,
      partial: 0,
      failed: 0,
      skipped: 0,
      startedAt: this.now().toISOString(),
      finishedAt: null,
      current: [],
      results: [],
      error: null,
    };

    this.jobs.set(job.id, job);
    this.activeId = job.id;
    this.prune();

    const done = this.waitFor(job.id);
    void this.execute(job, options);
    return { job, started: true, done };
  }

  waitFor(jobId: string): Promise<RunJob> {
    const job = this.jobs.get(jobId);
    if (!job) return Promise.reject(new Error(`Unknown job: ${jobId}`));
    if (job.status !== 'running') return Promise.resolve(job);

    return new Promise((resolve) => {
      const list = this.waiters.get(jobId) ?? [];
      list.push(resolve);
      this.waiters.set(jobId, list);
    });
  }

  private async execute(job: RunJob, options: StartRunOptions): Promise<void> {
    try {
      const targets = await planRunTargets(this.db, {
        mode: options.mode,
        ...(options.promptIds ? { promptIds: options.promptIds } : {}),
        ...(options.brandId ? { brandId: options.brandId } : {}),
        now: this.now(),
      });

      job.total = targets.length;

      const applyResult = (target: PlannedTarget, result: RunJobResult) => {
        job.current = job.current.filter(
          (item) => !(item.promptId === target.promptId && item.engine === target.engine),
        );
        job.results.push(result);
        job.completed += 1;
        if (result.status === 'ok') job.succeeded += 1;
        else if (result.status === 'partial') job.partial += 1;
        else if (result.status === 'skipped') job.skipped += 1;
        else job.failed += 1;
      };

      await executeRunTargets(
        targets,
        {
          ...this.deps,
          db: this.db,
          now: this.now,
          ...(this.concurrency ? { concurrency: this.concurrency } : {}),
        },
        {
          onStart: (target) => {
            job.current.push({
              promptId: target.promptId,
              queryText: target.queryText,
              engine: target.engine,
            });
          },
          onFinish: applyResult,
        },
      );

      job.status = 'completed';
    } catch (error) {
      job.status = 'failed';
      job.error = error instanceof Error ? error.message : String(error);
    } finally {
      job.finishedAt = this.now().toISOString();
      job.current = [];
      if (this.activeId === job.id) this.activeId = null;

      const pending = this.waiters.get(job.id) ?? [];
      this.waiters.delete(job.id);
      for (const resolve of pending) resolve(job);
    }
  }

  private prune(): void {
    const finished = [...this.jobs.values()].filter((job) => job.status !== 'running');
    const overflow = finished.length - this.maxRemembered;
    if (overflow <= 0) return;
    for (const job of finished.slice(0, overflow)) {
      this.jobs.delete(job.id);
    }
  }
}
