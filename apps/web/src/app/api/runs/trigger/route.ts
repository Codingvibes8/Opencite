import { NextResponse } from 'next/server';
import { firstIssue, readJson, triggerRequestSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

function workerBaseUrl(): string {
  return (process.env.WORKER_URL?.trim() || 'http://127.0.0.1:4000').replace(/\/+$/, '');
}

function workerHeaders(): HeadersInit {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = process.env.WORKER_TRIGGER_TOKEN?.trim();
  if (token) headers['x-worker-token'] = token;
  return headers;
}

function unreachableResponse(baseUrl: string, detail?: string) {
  return NextResponse.json(
    {
      error: `The OpenCite worker is not reachable at ${baseUrl}. Start it with "pnpm --filter @opencite/worker dev" (or "docker compose up -d" when self-hosting) and try again.${
        detail ? ` (${detail})` : ''
      }`,
      code: 'worker_unreachable',
    },
    { status: 503 },
  );
}

const WORKER_TIMEOUT_MS = 10_000;

/** Start a run on the worker: all prompts, or a selected subset via `{ promptIds }`. */
export async function POST(request: Request) {
  const raw = await readJson(request);
  if (raw === null) {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const parsed = triggerRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  }

  const promptIds = [...new Set(parsed.data?.promptIds ?? [])];
  const payload = promptIds.length > 0 ? { mode: 'selected', promptIds } : { mode: 'all' };
  const baseUrl = workerBaseUrl();

  let workerResponse: Response;
  try {
    workerResponse = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: workerHeaders(),
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(WORKER_TIMEOUT_MS),
    });
  } catch (error) {
    return unreachableResponse(baseUrl, error instanceof Error ? error.message : undefined);
  }

  const data = (await workerResponse.json().catch(() => null)) as
    | { job?: unknown; error?: string; code?: string }
    | null;

  if (workerResponse.status === 202 || workerResponse.status === 409) {
    if (!data?.job) {
      return NextResponse.json(
        { error: 'The worker did not return a job snapshot.', code: 'worker_bad_response' },
        { status: 502 },
      );
    }
    // 409 means a job is already running; the dashboard attaches to it and polls.
    return NextResponse.json(
      { job: data.job, attached: workerResponse.status === 409 },
      { status: 200 },
    );
  }

  if (workerResponse.status === 401) {
    return NextResponse.json(
      {
        error:
          'The worker rejected the trigger token. Make sure WORKER_TRIGGER_TOKEN matches on the web app and the worker.',
        code: 'worker_unauthorized',
      },
      { status: 502 },
    );
  }

  return NextResponse.json(
    {
      error: data?.error ?? `The worker responded with HTTP ${workerResponse.status}.`,
      code: data?.code ?? 'worker_error',
    },
    { status: 502 },
  );
}

/** Poll a worker job: GET /api/runs/trigger?jobId=... */
export async function GET(request: Request) {
  const jobId = new URL(request.url).searchParams.get('jobId')?.trim();
  if (!jobId) {
    return NextResponse.json({ error: 'jobId query parameter is required.' }, { status: 400 });
  }

  const baseUrl = workerBaseUrl();
  let workerResponse: Response;
  try {
    workerResponse = await fetch(`${baseUrl}/jobs/${encodeURIComponent(jobId)}`, {
      headers: workerHeaders(),
      cache: 'no-store',
      signal: AbortSignal.timeout(WORKER_TIMEOUT_MS),
    });
  } catch (error) {
    return unreachableResponse(baseUrl, error instanceof Error ? error.message : undefined);
  }

  const data = (await workerResponse.json().catch(() => null)) as
    | { job?: unknown; error?: string; code?: string }
    | null;

  if (workerResponse.status === 404) {
    return NextResponse.json(
      {
        error:
          'The worker has no record of this job. It may have restarted — trigger the run again from the dashboard.',
        code: 'job_not_found',
      },
      { status: 404 },
    );
  }

  if (!workerResponse.ok || !data?.job) {
    return NextResponse.json(
      {
        error: data?.error ?? `The worker responded with HTTP ${workerResponse.status}.`,
        code: data?.code ?? 'worker_error',
      },
      { status: 502 },
    );
  }

  return NextResponse.json({ job: data.job });
}
