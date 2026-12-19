import { and, eq, inArray, max } from 'drizzle-orm';
import { brands, prompts, runs, type Database, type PromptIntent, type PromptSchedule } from '@opencite/db';
import { ENGINE_IDS, type EngineId } from '@opencite/engines';
import type { RunMode } from './types';

export const DAY_MS = 24 * 60 * 60 * 1000;

export interface BrandContext {
  id: string;
  name: string;
  domain: string;
  aliases: string[];
  competitors: string[];
}

export interface PlannedTarget {
  promptId: string;
  queryText: string;
  intent: PromptIntent;
  schedule: PromptSchedule;
  engine: EngineId;
  brand: BrandContext;
}

export interface PlanRunInput {
  mode: RunMode;
  /** Restrict the run to specific prompts (required for `selected`, optional filter otherwise). */
  promptIds?: string[];
  /** Restrict the run to one brand/workspace. */
  brandId?: string;
  now?: Date;
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Runs executed before this instant are considered due again for the given cadence. */
export function scheduleCutoff(schedule: PromptSchedule, now: Date): Date {
  if (schedule === 'daily') return startOfUtcDay(now);
  return new Date(now.getTime() - 7 * DAY_MS);
}

export function isEngineDue(
  lastRunAt: Date | null | undefined,
  schedule: PromptSchedule,
  now: Date,
): boolean {
  if (!lastRunAt) return true;
  return lastRunAt.getTime() < scheduleCutoff(schedule, now).getTime();
}

function isEngineId(value: unknown): value is EngineId {
  return typeof value === 'string' && (ENGINE_IDS as readonly string[]).includes(value);
}

function normalizeEngines(engines: readonly string[]): EngineId[] {
  const selected = new Set(engines.filter(isEngineId));
  // Keep the canonical engine order so plans are deterministic.
  return ENGINE_IDS.filter((engine) => selected.has(engine));
}

/**
 * Resolve which (prompt × engine) pairs should execute for a run.
 * - `all`: every configured engine of every matching prompt.
 * - `selected`: every engine of the listed prompts.
 * - `due`: only engines whose prompt cadence window has elapsed with no run.
 */
export async function planRunTargets(
  db: Database,
  input: PlanRunInput,
): Promise<PlannedTarget[]> {
  const now = input.now ?? new Date();
  const promptIds = input.promptIds?.map((id) => id.trim()).filter(Boolean) ?? [];

  if (input.mode === 'selected' && promptIds.length === 0) {
    return [];
  }

  const conditions = [];
  if (input.brandId) conditions.push(eq(brands.id, input.brandId));
  if (promptIds.length > 0) conditions.push(inArray(prompts.id, promptIds));

  const rows = await db
    .select({
      promptId: prompts.id,
      queryText: prompts.queryText,
      intent: prompts.intent,
      schedule: prompts.schedule,
      engines: prompts.engines,
      brandId: brands.id,
      brandName: brands.name,
      brandDomain: brands.domain,
      brandAliases: brands.aliases,
      brandCompetitors: brands.competitors,
    })
    .from(prompts)
    .innerJoin(brands, eq(prompts.brandId, brands.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(prompts.createdAt, prompts.id);

  if (rows.length === 0) return [];

  let lastRunByPromptEngine = new Map<string, Date>();
  if (input.mode === 'due') {
    const latestRuns = await db
      .select({
        promptId: runs.promptId,
        engine: runs.engine,
        lastRunAt: max(runs.executedAt),
      })
      .from(runs)
      .where(
        inArray(
          runs.promptId,
          rows.map((row) => row.promptId),
        ),
      )
      .groupBy(runs.promptId, runs.engine);

    lastRunByPromptEngine = new Map(
      latestRuns.map((row) => [
        `${row.promptId}:${row.engine}`,
        row.lastRunAt ? new Date(row.lastRunAt) : new Date(0),
      ]),
    );
  }

  const targets: PlannedTarget[] = [];

  for (const row of rows) {
    const brand: BrandContext = {
      id: row.brandId,
      name: row.brandName,
      domain: row.brandDomain,
      aliases: row.brandAliases ?? [],
      competitors: row.brandCompetitors ?? [],
    };

    for (const engine of normalizeEngines(row.engines ?? [])) {
      if (input.mode === 'due') {
        const lastRunAt = lastRunByPromptEngine.get(`${row.promptId}:${engine}`);
        if (!isEngineDue(lastRunAt, row.schedule, now)) continue;
      }

      targets.push({
        promptId: row.promptId,
        queryText: row.queryText,
        intent: row.intent,
        schedule: row.schedule,
        engine,
        brand,
      });
    }
  }

  return targets;
}
