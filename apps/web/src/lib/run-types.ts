import type { EngineId } from './engines';

export type RunMode = 'all' | 'due' | 'selected';
export type TargetStatus = 'ok' | 'partial' | 'skipped' | 'failed';

export interface RunJobCurrent {
  promptId: string;
  queryText: string;
  engine: EngineId;
}

export interface RunJobResult {
  promptId: string;
  queryText: string;
  engine: EngineId;
  status: TargetStatus;
  runId?: string;
  brandMentioned?: boolean;
  rankPosition?: number | null;
  error?: string;
  durationMs: number;
}

/** Mirrors apps/worker/src/types.ts — the job snapshot returned by the worker API. */
export interface RunJob {
  id: string;
  mode: RunMode;
  status: 'running' | 'completed' | 'failed';
  total: number;
  completed: number;
  succeeded: number;
  partial: number;
  failed: number;
  skipped: number;
  startedAt: string;
  finishedAt: string | null;
  current: RunJobCurrent[];
  results: RunJobResult[];
  error: string | null;
}
