import { createDatabaseConnection } from '@opencite/db';
import { getEngineConfiguration } from '@opencite/engines';
import { EXTRACTOR_API_KEY_ENV } from '@opencite/extractor';
import { loadWorkerConfig, loadWorkerEnv } from './config';
import { JobManager } from './job-manager';
import { createRunJobDeps } from './run-job';
import { startScheduler, type RunningScheduler } from './scheduler';
import { createWorkerServer } from './server';

function log(message: string): void {
  console.log(`[worker] ${new Date().toISOString()} ${message}`);
}

async function main(): Promise<void> {
  loadWorkerEnv();

  const config = loadWorkerConfig();
  const connection = createDatabaseConnection();

  try {
    await connection.client`select 1`;
  } catch (error) {
    await connection.close().catch(() => undefined);
    throw new Error(
      `Cannot reach PostgreSQL at DATABASE_URL. Is the database running? (${
        error instanceof Error ? error.message : String(error)
      })`,
    );
  }

  const deps = createRunJobDeps(connection.db, process.env);
  const jobs = new JobManager({ db: connection.db, deps, concurrency: config.concurrency });
  const server = createWorkerServer({ jobs, config });

  log('OpenCite worker starting');
  log(`Database connected · concurrency ${config.concurrency}`);
  for (const engine of getEngineConfiguration(process.env)) {
    log(
      `  ${engine.configured ? '✓' : '·'} ${engine.label.padEnd(10)} ${
        engine.configured ? 'BYOK key found' : `set ${engine.envVar} to enable`
      }`,
    );
  }
  if (config.extractor?.apiKey) {
    log(`  ✓ Extractor  ${config.extractor.provider}${config.extractor.model ? ` (${config.extractor.model})` : ''}`);
  } else if (config.extractor) {
    log(`  ! Extractor  ${config.extractor.provider} selected but ${EXTRACTOR_API_KEY_ENV[config.extractor.provider]} is missing — runs will be saved as partial`);
  } else {
    log('  ! Extractor  no LLM key found — runs will be saved without parsed mentions');
  }

  const sweepDue = async (reason: string): Promise<void> => {
    if (jobs.isRunning()) {
      log(`Skipping ${reason} sweep — job ${jobs.activeJobId ?? ''} is already running`);
      return;
    }
    const { job, started, done } = jobs.start({ mode: 'due' });
    if (!started) return;

    log(`${reason}: started job ${job.id} (due prompts)`);
    const finished = await done;
    log(
      `${reason}: job ${finished.id} ${finished.status} — ${finished.succeeded} ok, ${finished.partial} partial, ${finished.skipped} skipped, ${finished.failed} failed (${finished.total} target${finished.total === 1 ? '' : 's'})`,
    );
    if (finished.total === 0) {
      log('Nothing was due. Adjust RUN_CRON_SCHEDULE or trigger a run from the dashboard.');
    }
    if (finished.error) log(`Job error: ${finished.error}`);
  };

  let scheduler: RunningScheduler | null = null;
  if (config.cronEnabled) {
    scheduler = startScheduler({
      expression: config.cronSchedule,
      timezone: config.cronTimezone,
      onTick: () => sweepDue('[cron]'),
    });
    log(`Scheduler active: "${scheduler.expression}" (${scheduler.timezone})`);
  } else {
    log('Scheduler disabled (RUN_CRON_ENABLED=false) — HTTP triggers still work');
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  log(`HTTP API listening on http://${config.host}:${config.port}`);
  log(`  POST /run · GET /jobs/:id · GET /health`);
  log(
    config.triggerToken
      ? 'Worker token auth enabled for /run and /jobs (x-worker-token)'
      : 'Worker token auth disabled — set WORKER_TRIGGER_TOKEN to protect /run and /jobs',
  );

  if (config.runOnStartup) {
    void sweepDue('[startup]');
  }

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    log(`${signal} received — shutting down`);

    scheduler?.stop();
    server.close(() => {
      void connection.close().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  console.error('[worker] Fatal startup error:', error instanceof Error ? error.message : error);
  process.exit(1);
});
