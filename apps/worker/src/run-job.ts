import { mentions, runs, type Database, type NewMention } from '@opencite/db';
import {
  ENGINE_API_KEY_ENV,
  ENGINE_IDS,
  getEngineApiKeyFromEnv,
  isEngineError,
  normalizeCitations,
  runEnginePrompt,
  type EngineId,
  type EngineRunResult,
} from '@opencite/engines';
import {
  EXTRACTOR_API_KEY_ENV,
  extractMentions,
  isExtractorError,
  type ExtractionOutput,
} from '@opencite/extractor';
import { resolveExtractorConfig, type ExtractorRuntimeConfig } from './config';
import type { PlannedTarget } from './planner';
import { findBrandSnippet } from './snippet';
import type { RunJobResult } from './types';

export type EngineRunner = (input: {
  engine: EngineId;
  queryText: string;
  apiKey: string;
}) => Promise<EngineRunResult>;

export type MentionExtractor = typeof extractMentions;

export interface RunJobDeps {
  db: Database;
  extractor: ExtractorRuntimeConfig | null;
  engineApiKeys: Record<EngineId, string | undefined>;
  concurrency?: number;
  now?: () => Date;
  /** Overridable for tests. */
  runEngine?: EngineRunner;
  extract?: MentionExtractor;
}

export interface RunJobHooks {
  onStart?: (target: PlannedTarget) => void;
  onFinish?: (target: PlannedTarget, result: RunJobResult) => void;
}

function errorMessage(error: unknown): string {
  if (isEngineError(error) || isExtractorError(error)) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}

/** Build production dependencies from the database and environment variables. */
export function createRunJobDeps(
  db: Database,
  env: NodeJS.ProcessEnv = process.env,
  overrides: Partial<Pick<RunJobDeps, 'concurrency' | 'now' | 'runEngine' | 'extract'>> = {},
): RunJobDeps {
  const engineApiKeys = Object.fromEntries(
    ENGINE_IDS.map((engine) => [engine, getEngineApiKeyFromEnv(engine, env)]),
  ) as Record<EngineId, string | undefined>;

  return {
    db,
    engineApiKeys,
    extractor: resolveExtractorConfig(env),
    ...overrides,
  };
}

function missingExtractorMessage(extractor: ExtractorRuntimeConfig | null): string {
  if (extractor) {
    return `Mention extraction skipped: ${EXTRACTOR_API_KEY_ENV[extractor.provider]} is not configured. The raw response was saved.`;
  }
  return 'Mention extraction skipped: no extraction key is configured. Set OPENAI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY. The raw response was saved.';
}

async function runSingleTarget(
  target: PlannedTarget,
  deps: RunJobDeps,
  now: () => Date,
): Promise<RunJobResult> {
  const startedMs = performance.now();
  const base = {
    promptId: target.promptId,
    queryText: target.queryText,
    engine: target.engine,
  };
  const elapsed = () => Math.max(0, Math.round(performance.now() - startedMs));

  const apiKey = deps.engineApiKeys[target.engine]?.trim();
  if (!apiKey) {
    return {
      ...base,
      status: 'skipped',
      error: `${ENGINE_API_KEY_ENV[target.engine]} is not configured — engine skipped.`,
      durationMs: elapsed(),
    };
  }

  let engineResult: EngineRunResult;
  try {
    const runEngine = deps.runEngine ?? runEnginePrompt;
    engineResult = await runEngine({
      engine: target.engine,
      queryText: target.queryText,
      apiKey,
    });
  } catch (error) {
    return { ...base, status: 'failed', error: errorMessage(error), durationMs: elapsed() };
  }

  let extraction: ExtractionOutput | null = null;
  let extractionError: string | null = null;

  if (!deps.extractor || !deps.extractor.apiKey) {
    extractionError = missingExtractorMessage(deps.extractor);
  } else {
    try {
      const extract = deps.extract ?? extractMentions;
      extraction = await extract({
        brand: {
          name: target.brand.name,
          aliases: target.brand.aliases,
          competitors: target.brand.competitors,
        },
        prompt: target.queryText,
        engine: target.engine,
        rawResponse: engineResult.rawResponse,
        llm: {
          provider: deps.extractor.provider,
          apiKey: deps.extractor.apiKey,
          ...(deps.extractor.model ? { model: deps.extractor.model } : {}),
        },
      });
    } catch (error) {
      extractionError = errorMessage(error);
    }
  }

  const citations = normalizeCitations([
    ...engineResult.citations,
    ...(extraction?.citedUrls ?? []),
  ]);
  const executedAt = now();

  try {
    const runId = await deps.db.transaction(async (tx) => {
      const [insertedRun] = await tx
        .insert(runs)
        .values({
          promptId: target.promptId,
          engine: target.engine,
          rawResponse: engineResult.rawResponse,
          citations,
          latencyMs: engineResult.latencyMs,
          tokenCost: engineResult.tokenCost,
          executedAt,
        })
        .returning({ id: runs.id });

      if (!insertedRun) throw new Error('Run insert did not return a row.');

      const mentionRows: NewMention[] = [];

      if (extraction?.primaryBrandMentioned) {
        mentionRows.push({
          runId: insertedRun.id,
          brandName: target.brand.name,
          isPrimaryBrand: true,
          position: extraction.rankPosition,
          sentiment: extraction.sentiment,
          snippet: findBrandSnippet(engineResult.rawResponse, [
            target.brand.name,
            ...target.brand.aliases,
          ]),
        });
      }

      if (extraction) {
        for (const competitor of extraction.competitorsMentioned) {
          mentionRows.push({
            runId: insertedRun.id,
            brandName: competitor.name,
            isPrimaryBrand: false,
            position: competitor.position,
            sentiment: competitor.sentiment,
            snippet: competitor.snippet,
          });
        }
      }

      if (mentionRows.length > 0) {
        await tx.insert(mentions).values(mentionRows);
      }

      return insertedRun.id;
    });

    const shared = {
      ...base,
      runId,
      brandMentioned: extraction?.primaryBrandMentioned ?? false,
      rankPosition: extraction?.rankPosition ?? null,
      durationMs: elapsed(),
    };

    if (extractionError) {
      return { ...shared, status: 'partial', error: extractionError };
    }
    return { ...shared, status: 'ok' };
  } catch (error) {
    return {
      ...base,
      status: 'failed',
      error: `Could not save the run: ${errorMessage(error)}`,
      durationMs: elapsed(),
    };
  }
}

/**
 * Execute planned targets with a bounded concurrency pool. One target failure never
 * aborts the job: every target resolves to ok / partial / skipped / failed.
 */
export async function executeRunTargets(
  targets: readonly PlannedTarget[],
  deps: RunJobDeps,
  hooks: RunJobHooks = {},
): Promise<RunJobResult[]> {
  const now = deps.now ?? (() => new Date());
  const concurrency = Math.max(1, Math.min(deps.concurrency ?? 3, targets.length || 1));
  const results: Array<RunJobResult | undefined> = new Array(targets.length);
  let nextIndex = 0;

  const worker = async (): Promise<void> => {
    while (nextIndex < targets.length) {
      const index = nextIndex;
      nextIndex += 1;
      const target = targets[index];
      if (!target) continue;

      hooks.onStart?.(target);
      const result = await runSingleTarget(target, deps, now);
      results[index] = result;
      hooks.onFinish?.(target, result);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results.filter((result): result is RunJobResult => result !== undefined);
}
