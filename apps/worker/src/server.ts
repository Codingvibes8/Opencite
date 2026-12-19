import { timingSafeEqual } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { getEngineConfiguration } from '@opencite/engines';
import { EXTRACTOR_API_KEY_ENV } from '@opencite/extractor';
import { resolveExtractorConfig, type WorkerConfig } from './config';
import type { JobManager } from './job-manager';
import {
  RUN_MODES,
  type RunMode,
  type WorkerErrorPayload,
  type WorkerJobPayload,
} from './types';

const MAX_BODY_BYTES = 64 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code = 'bad_request') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface WorkerServerOptions {
  jobs: JobManager;
  config: WorkerConfig;
  env?: NodeJS.ProcessEnv;
  startedAt?: number;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(
  res: ServerResponse,
  status: number,
  message: string,
  extra: Partial<WorkerErrorPayload> = {},
): void {
  sendJson(res, status, { error: message, ...extra } satisfies WorkerErrorPayload);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;

    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'Request body is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size === 0) {
        resolve(undefined);
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'Request body must be valid JSON.'));
      }
    });
    req.on('error', (error) => reject(error));
  });
}

function headerValue(req: IncomingMessage, name: string): string | null {
  const value = req.headers[name];
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function isAuthorized(req: IncomingMessage, expectedToken: string | null): boolean {
  if (!expectedToken) return true;

  const bearer = headerValue(req, 'authorization');
  const provided =
    headerValue(req, 'x-worker-token') ??
    (bearer?.toLowerCase().startsWith('bearer ') ? bearer.slice(7).trim() : null);

  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expectedToken);
  return a.length === b.length && timingSafeEqual(a, b);
}

interface ParsedRunRequest {
  mode: RunMode;
  promptIds?: string[];
  brandId?: string;
}

export function parseRunRequestBody(raw: unknown): ParsedRunRequest {
  if (raw !== undefined && raw !== null && (typeof raw !== 'object' || Array.isArray(raw))) {
    throw new HttpError(400, 'Request body must be a JSON object.');
  }
  const body = (raw ?? {}) as Record<string, unknown>;

  let promptIds: string[] | undefined;
  if (body.promptIds !== undefined) {
    if (!Array.isArray(body.promptIds)) {
      throw new HttpError(400, 'promptIds must be an array of prompt ids.');
    }
    const unique = [...new Set(body.promptIds.map((value) => (typeof value === 'string' ? value.trim() : '')))];
    const invalid = unique.find((id) => !UUID_PATTERN.test(id));
    if (invalid !== undefined) {
      throw new HttpError(400, `promptIds contains an invalid id: "${invalid || '(empty)'}".`);
    }
    promptIds = unique;
  }

  let brandId: string | undefined;
  if (body.brandId !== undefined && body.brandId !== null && body.brandId !== '') {
    if (typeof body.brandId !== 'string' || !UUID_PATTERN.test(body.brandId.trim())) {
      throw new HttpError(400, 'brandId must be a valid id.');
    }
    brandId = body.brandId.trim();
  }

  let mode: RunMode;
  if (body.mode === undefined || body.mode === null || body.mode === '') {
    mode = promptIds && promptIds.length > 0 ? 'selected' : 'all';
  } else if (typeof body.mode === 'string' && (RUN_MODES as readonly string[]).includes(body.mode)) {
    mode = body.mode as RunMode;
  } else {
    throw new HttpError(400, `mode must be one of: ${RUN_MODES.join(', ')}.`);
  }

  if (mode === 'selected') {
    if (!promptIds || promptIds.length === 0) {
      throw new HttpError(400, 'A selected run requires at least one prompt id in promptIds.');
    }
  } else if (promptIds && promptIds.length > 0) {
    // Filtering "all" by ids is the same as a selected run; keep the semantics obvious.
    mode = 'selected';
  } else {
    promptIds = undefined;
  }

  return {
    mode,
    ...(promptIds && promptIds.length > 0 ? { promptIds } : {}),
    ...(brandId ? { brandId } : {}),
  };
}

/**
 * Worker HTTP API (internal):
 *   GET  /health          → setup status for engines, extractor and cron
 *   POST /run             → start a run ({ mode?, promptIds?, brandId? }); 202 or 409
 *   GET  /jobs/:id        → job progress/results for polling
 *   GET  /jobs            → recent jobs
 */
export function createWorkerServer(options: WorkerServerOptions): Server {
  const { jobs, config } = options;
  const env = options.env ?? process.env;
  const startedAt = options.startedAt ?? Date.now();

  const health = () => {
    const extractor = resolveExtractorConfig(env);
    return {
      ok: true,
      service: 'opencite-worker',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      engines: getEngineConfiguration(env).map((engine) => ({
        engine: engine.engine,
        label: engine.label,
        envVar: engine.envVar,
        configured: engine.configured,
        defaultModel: engine.defaultModel,
      })),
      extractor: extractor
        ? {
            provider: extractor.provider,
            configured: Boolean(extractor.apiKey),
            envVar: EXTRACTOR_API_KEY_ENV[extractor.provider],
          }
        : { provider: null, configured: false, envVar: null },
      cron: {
        enabled: config.cronEnabled,
        schedule: config.cronSchedule,
        timezone: config.cronTimezone,
      },
      activeJobId: jobs.activeJobId,
    };
  };

  const handler = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const method = req.method?.toUpperCase() ?? 'GET';
    const url = new URL(req.url ?? '/', 'http://worker.local');
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (pathname === '/health') {
      if (method !== 'GET') {
        sendError(res, 405, 'Method not allowed.');
        return;
      }
      sendJson(res, 200, health());
      return;
    }

    const isApiRoute = pathname === '/run' || pathname === '/jobs' || pathname.startsWith('/jobs/');
    if (!isApiRoute) {
      sendError(res, 404, 'Not found.');
      return;
    }

    if (!isAuthorized(req, config.triggerToken)) {
      sendError(res, 401, 'Missing or invalid worker token.', { code: 'unauthorized' });
      return;
    }

    if (pathname === '/run') {
      if (method !== 'POST') {
        sendError(res, 405, 'Method not allowed.');
        return;
      }

      const parsed = parseRunRequestBody(await readJsonBody(req));
      const { job, started } = jobs.start(parsed);

      if (!started) {
        sendJson(res, 409, {
          error: 'A run is already in progress.',
          code: 'job_in_progress',
          job,
        } satisfies WorkerErrorPayload);
        return;
      }

      sendJson(res, 202, { job } satisfies WorkerJobPayload);
      return;
    }

    if (pathname === '/jobs') {
      if (method !== 'GET') {
        sendError(res, 405, 'Method not allowed.');
        return;
      }
      sendJson(res, 200, { jobs: jobs.listJobs(), activeJobId: jobs.activeJobId });
      return;
    }

    if (method !== 'GET') {
      sendError(res, 405, 'Method not allowed.');
      return;
    }

    const jobId = decodeURIComponent(pathname.slice('/jobs/'.length));
    const job = jobs.getJob(jobId);
    if (!job) {
      sendError(res, 404, 'Job not found.', { code: 'job_not_found' });
      return;
    }
    sendJson(res, 200, { job } satisfies WorkerJobPayload);
  };

  return createServer((req, res) => {
    handler(req, res).catch((error: unknown) => {
      if (res.headersSent) {
        res.end();
        return;
      }
      if (error instanceof HttpError) {
        sendError(res, error.status, error.message, { code: error.code });
        return;
      }
      const message = error instanceof Error ? error.message : 'Unexpected worker error.';
      sendError(res, 500, message, { code: 'internal_error' });
    });
  });
}
