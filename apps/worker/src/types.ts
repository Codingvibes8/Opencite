import type { EngineId } from '@opencite/engines';

export const RUN_MODES = ['all', 'due', 'selected'] as const;
export type RunMode = (typeof RUN_MODES)[number];

export const TARGET_STATUSES = ['ok', 'partial', 'skipped', 'failed'] as const;
export type TargetStatus = (typeof TARGET_STATUSES)[number];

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
  /** Targets currently being executed (one entry per in-flight engine call). */
  current: RunJobCurrent[];
  results: RunJobResult[];
  error: string | null;
}

/** Shape returned by POST /run and GET /jobs/:id from the worker HTTP server. */
export interface WorkerJobPayload {
  job: RunJob;
}

export interface WorkerErrorPayload {
  error: string;
  code?: string;
  job?: RunJob;
}
