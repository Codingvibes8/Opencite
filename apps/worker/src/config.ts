import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import {
  EXTRACTOR_API_KEY_ENV,
  EXTRACTOR_PROVIDERS,
  type ExtractorProvider,
} from '@opencite/extractor';

/**
 * Load environment variables for local development.
 * Precedence (lowest → highest): root .env → root .env.local → package/cwd .env → existing process env.
 */
export function loadWorkerEnv(): void {
  const root = resolve(import.meta.dirname, '../../..');
  loadEnv({ path: resolve(root, '.env'), quiet: true });
  loadEnv({ path: resolve(root, '.env.local'), override: true, quiet: true });
  loadEnv({ quiet: true });
}

export interface ExtractorRuntimeConfig {
  provider: ExtractorProvider;
  apiKey: string | null;
  model?: string;
}

export interface WorkerConfig {
  port: number;
  host: string;
  /** When set, POST /run and GET /jobs* require the `x-worker-token` header. */
  triggerToken: string | null;
  cronEnabled: boolean;
  cronSchedule: string;
  cronTimezone: string;
  runOnStartup: boolean;
  concurrency: number;
  extractor: ExtractorRuntimeConfig | null;
}

export function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

function parsePositiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer (received "${value}").`);
  }
  return parsed;
}

export function extractorKeyFromEnv(
  provider: ExtractorProvider,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (provider === 'openai') return env.OPENAI_API_KEY?.trim() || null;
  return env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || env.GEMINI_API_KEY?.trim() || null;
}

/**
 * Pick the extraction provider: honour EXTRACTOR_PROVIDER when set, otherwise prefer
 * whichever BYOK key is configured (OpenAI first, then Gemini).
 */
export function resolveExtractorConfig(
  env: NodeJS.ProcessEnv = process.env,
): ExtractorRuntimeConfig | null {
  const requested = env.EXTRACTOR_PROVIDER?.trim().toLowerCase();
  let provider: ExtractorProvider | null = null;

  if (requested) {
    if (!(EXTRACTOR_PROVIDERS as readonly string[]).includes(requested)) {
      throw new Error(
        `EXTRACTOR_PROVIDER must be one of ${EXTRACTOR_PROVIDERS.join(', ')} (received "${requested}").`,
      );
    }
    provider = requested as ExtractorProvider;
  } else if (env.OPENAI_API_KEY?.trim()) {
    provider = 'openai';
  } else if (env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || env.GEMINI_API_KEY?.trim()) {
    provider = 'gemini';
  }

  if (!provider) return null;

  const model = env.EXTRACTOR_MODEL?.trim() || undefined;
  return {
    provider,
    apiKey: extractorKeyFromEnv(provider, env),
    ...(model ? { model } : {}),
  };
}

export function extractorEnvVar(provider: ExtractorProvider): string {
  return EXTRACTOR_API_KEY_ENV[provider];
}

export function loadWorkerConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  return {
    port: parsePositiveInt(env.WORKER_PORT, 4000, 'WORKER_PORT'),
    host: env.WORKER_HOST?.trim() || '0.0.0.0',
    triggerToken: env.WORKER_TRIGGER_TOKEN?.trim() || null,
    cronEnabled: parseBoolean(env.RUN_CRON_ENABLED, true),
    cronSchedule: env.RUN_CRON_SCHEDULE?.trim() || '0 8 * * *',
    cronTimezone: env.RUN_CRON_TIMEZONE?.trim() || 'UTC',
    runOnStartup: parseBoolean(env.RUN_ON_STARTUP, false),
    concurrency: parsePositiveInt(env.RUN_CONCURRENCY, 3, 'RUN_CONCURRENCY'),
    extractor: resolveExtractorConfig(env),
  };
}
