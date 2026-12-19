import cron from 'node-cron';

export interface SchedulerOptions {
  expression: string;
  timezone: string;
  onTick: () => void | Promise<void>;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}

export interface RunningScheduler {
  expression: string;
  timezone: string;
  stop: () => void;
}

/**
 * Schedule the due-prompt sweep with node-cron. Overlapping ticks are prevented in
 * two layers: node-cron's noOverlap guard plus the JobManager single-active-job lock.
 */
export function startScheduler(options: SchedulerOptions): RunningScheduler {
  const logger = options.logger ?? console;
  const expression = options.expression.trim();

  if (!cron.validate(expression)) {
    throw new Error(
      `Invalid RUN_CRON_SCHEDULE "${options.expression}". Use a standard 5-field cron expression, e.g. "0 8 * * *".`,
    );
  }

  const task = cron.schedule(
    expression,
    () => {
      void Promise.resolve()
        .then(() => options.onTick())
        .catch((error: unknown) => {
          logger.error(
            `[cron] scheduled tick failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        });
    },
    { timezone: options.timezone, name: 'opencite-due-prompts', noOverlap: true },
  );

  return {
    expression,
    timezone: options.timezone,
    stop: () => {
      void task.stop();
    },
  };
}
