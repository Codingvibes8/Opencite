import { cache } from 'react';
import { and, asc, count, desc, eq, gte, inArray, lt, max } from 'drizzle-orm';
import { brands, mentions, prompts, reports, runs, workspaces } from '@opencite/db';
import { getDb } from './db';
import {
  ENGINE_IDS,
  isEngineId,
  type EngineId,
  type PromptIntent,
  type PromptSchedule,
  type Sentiment,
} from './engines';
import { formatRelativeTime } from './format';
import {
  buildBrandLeaderboard,
  buildCitationSources,
  buildDailyKpiSeries,
  buildEngineBreakdown,
  buildReportWindow,
  buildSovSeries,
  buildWindows,
  computeKpis,
  filterRunsByWindow,
  summarizeRuns,
  type BrandLeaderboardRow,
  type CitationSourceRow,
  type DailyKpiPoint,
  type EngineBreakdownRow,
  type KpiSet,
  type MentionLike,
  type ReportingWindows,
  type RunLike,
  type RunSummary,
  type SovPoint,
} from './metrics';

export interface ActiveBrand {
  workspaceId: string;
  workspaceName: string;
  plan: 'free' | 'pro' | 'agency';
  brandId: string;
  brandName: string;
  domain: string;
  aliases: string[];
  competitors: string[];
}

/** Single-workspace self-host model: the first brand in the database is the active brand. */
export const getActiveBrand = cache(async (): Promise<ActiveBrand | null> => {
  const db = getDb();
  const [row] = await db
    .select({ workspace: workspaces, brand: brands })
    .from(brands)
    .innerJoin(workspaces, eq(brands.workspaceId, workspaces.id))
    .orderBy(asc(brands.createdAt), asc(brands.id))
    .limit(1);

  if (!row) return null;
  return {
    workspaceId: row.workspace.id,
    workspaceName: row.workspace.name,
    plan: row.workspace.plan,
    brandId: row.brand.id,
    brandName: row.brand.name,
    domain: row.brand.domain,
    aliases: row.brand.aliases ?? [],
    competitors: row.brand.competitors ?? [],
  };
});

/** Shell data for the dashboard chrome; never throws so the layout can render on a cold DB. */
export const getShellData = cache(
  async (): Promise<{ workspaceName: string; brandName: string; plan: string } | null> => {
    try {
      const active = await getActiveBrand();
      if (!active) return null;
      return {
        workspaceName: active.workspaceName,
        brandName: active.brandName,
        plan: active.plan,
      };
    } catch {
      return null;
    }
  },
);

export function brandNamesFor(brand: { brandName?: string; name?: string; competitors: string[] }): string[] {
  const primary = brand.name ?? brand.brandName ?? '';
  const seen = new Set<string>();
  const names: string[] = [];
  for (const name of [primary, ...brand.competitors]) {
    const trimmed = name.trim();
    if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
    seen.add(trimmed.toLowerCase());
    names.push(trimmed);
  }
  return names;
}

function normalizeEngineList(values: readonly string[] | null | undefined): EngineId[] {
  const selected = new Set((values ?? []).filter(isEngineId));
  return ENGINE_IDS.filter((engine) => selected.has(engine));
}

/** Load runs (with their mentions) for one brand inside [start, end), oldest first. */
async function loadBrandRuns(brandId: string, start: Date, end: Date): Promise<RunLike[]> {
  const db = getDb();
  const rows = await db
    .select({
      run: runs,
      promptId: prompts.id,
      queryText: prompts.queryText,
      intent: prompts.intent,
    })
    .from(runs)
    .innerJoin(prompts, eq(runs.promptId, prompts.id))
    .where(and(eq(prompts.brandId, brandId), gte(runs.executedAt, start), lt(runs.executedAt, end)))
    .orderBy(asc(runs.executedAt), asc(runs.id));

  if (rows.length === 0) return [];

  const runIds = rows.map((row) => row.run.id);
  const mentionRows = await db
    .select({
      runId: mentions.runId,
      brandName: mentions.brandName,
      isPrimaryBrand: mentions.isPrimaryBrand,
      position: mentions.position,
      sentiment: mentions.sentiment,
      snippet: mentions.snippet,
    })
    .from(mentions)
    .where(inArray(mentions.runId, runIds));

  const mentionsByRun = new Map<string, MentionLike[]>();
  for (const mention of mentionRows) {
    const list = mentionsByRun.get(mention.runId) ?? [];
    list.push({
      brandName: mention.brandName,
      isPrimaryBrand: mention.isPrimaryBrand,
      position: mention.position,
      sentiment: mention.sentiment as Sentiment,
      snippet: mention.snippet,
    });
    mentionsByRun.set(mention.runId, list);
  }

  return rows.map((row) => ({
    id: row.run.id,
    promptId: row.promptId,
    engine: row.run.engine as EngineId,
    executedAt: row.run.executedAt,
    citations: row.run.citations ?? [],
    latencyMs: row.run.latencyMs,
    tokenCost: row.run.tokenCost,
    mentions: mentionsByRun.get(row.run.id) ?? [],
    prompt: {
      queryText: row.queryText,
      intent: row.intent as PromptIntent,
    },
  }));
}

export interface OverviewData {
  brand: { name: string; domain: string; aliases: string[]; competitors: string[] };
  promptCount: number;
  windows: ReportingWindows;
  current: RunSummary;
  previous: RunSummary;
  kpis: KpiSet;
  daily: DailyKpiPoint[];
  sovSeries: SovPoint[];
  brandNames: string[];
  leaderboard: BrandLeaderboardRow[];
  sources: CitationSourceRow[];
  engines: EngineBreakdownRow[];
  latestRunAt: Date | null;
  latestRunLabel: string;
  allRunCount: number;
  totalTrackedCostUsd: number;
}

export async function getOverviewData(now: Date = new Date()): Promise<OverviewData | null> {
  const active = await getActiveBrand();
  if (!active) return null;

  const db = getDb();
  const windows = buildWindows(now);
  const brandNames = brandNamesFor({ name: active.brandName, competitors: active.competitors });

  const [promptRows, runRows, latestRows] = await Promise.all([
    db
      .select({ id: prompts.id })
      .from(prompts)
      .where(eq(prompts.brandId, active.brandId)),
    loadBrandRuns(active.brandId, windows.chartStart, windows.kpiEnd),
    db
      .select({ lastRunAt: max(runs.executedAt) })
      .from(runs)
      .innerJoin(prompts, eq(runs.promptId, prompts.id))
      .where(eq(prompts.brandId, active.brandId)),
  ]);

  const latestRaw = latestRows[0]?.lastRunAt;
  const latestRunAt = latestRaw ? new Date(latestRaw) : null;

  const kpiRuns = filterRunsByWindow(runRows, windows.kpiStart, windows.kpiEnd);
  const previousRuns = filterRunsByWindow(runRows, windows.prevStart, windows.prevEnd);
  const current = summarizeRuns(kpiRuns, active.brandName);
  const previous = summarizeRuns(previousRuns, active.brandName);

  const brand = {
    name: active.brandName,
    domain: active.domain,
    aliases: active.aliases,
    competitors: active.competitors,
  };

  return {
    brand,
    promptCount: promptRows.length,
    windows,
    current,
    previous,
    kpis: computeKpis(current, previous),
    daily: buildDailyKpiSeries(runRows, windows.days),
    sovSeries: buildSovSeries(runRows, brandNames, windows.days),
    brandNames,
    leaderboard: buildBrandLeaderboard(kpiRuns, brandNames, active.brandName),
    sources: buildCitationSources(kpiRuns, active.domain),
    engines: buildEngineBreakdown(kpiRuns),
    latestRunAt,
    latestRunLabel: formatRelativeTime(latestRunAt, now),
    allRunCount: kpiRuns.length,
    totalTrackedCostUsd: current.totalTokenCost,
  };
}

export interface PromptListRow {
  id: string;
  queryText: string;
  intent: PromptIntent;
  engines: EngineId[];
  schedule: PromptSchedule;
  runCount: number;
  lastRunAt: string | null;
  lastRunLabel: string;
  createdAt: string;
}

export async function getPromptsPageData(
  now: Date = new Date(),
): Promise<{ brandName: string; prompts: PromptListRow[] } | null> {
  const active = await getActiveBrand();
  if (!active) return null;

  const db = getDb();
  const [promptRows, statRows] = await Promise.all([
    db
      .select()
      .from(prompts)
      .where(eq(prompts.brandId, active.brandId))
      .orderBy(asc(prompts.createdAt), asc(prompts.id)),
    db
      .select({
        promptId: runs.promptId,
        runCount: count(),
        lastRunAt: max(runs.executedAt),
      })
      .from(runs)
      .innerJoin(prompts, eq(runs.promptId, prompts.id))
      .where(eq(prompts.brandId, active.brandId))
      .groupBy(runs.promptId),
  ]);

  const stats = new Map(
    statRows.map((row) => [
      row.promptId,
      { runCount: Number(row.runCount), lastRunAt: row.lastRunAt ? new Date(row.lastRunAt) : null },
    ]),
  );

  return {
    brandName: active.brandName,
    prompts: promptRows.map((prompt) => {
      const stat = stats.get(prompt.id);
      const lastRunAt = stat?.lastRunAt ?? null;
      return {
        id: prompt.id,
        queryText: prompt.queryText,
        intent: prompt.intent as PromptIntent,
        engines: normalizeEngineList(prompt.engines),
        schedule: prompt.schedule,
        runCount: stat?.runCount ?? 0,
        lastRunAt: lastRunAt ? lastRunAt.toISOString() : null,
        lastRunLabel: formatRelativeTime(lastRunAt, now),
        createdAt: prompt.createdAt.toISOString(),
      };
    }),
  };
}

export interface RunMentionDTO {
  brandName: string;
  isPrimaryBrand: boolean;
  position: number | null;
  sentiment: Sentiment;
  snippet: string;
}

export interface RunDTO {
  id: string;
  engine: EngineId;
  rawResponse: string;
  citations: string[];
  latencyMs: number;
  tokenCost: number;
  executedAt: string;
  mentions: RunMentionDTO[];
}

export interface RunsPageData {
  brandName: string;
  brandNames: string[];
  competitorNames: string[];
  prompts: PromptListRow[];
  selectedPrompt: PromptListRow | null;
  /** Up to two most recent runs per engine, newest first. */
  runsByEngine: Partial<Record<EngineId, RunDTO[]>>;
}

export async function getRunsPageData(promptParam?: string): Promise<RunsPageData | null> {
  const promptData = await getPromptsPageData();
  const active = await getActiveBrand();
  if (!promptData || !active) return null;

  const selectedPrompt =
    promptData.prompts.find((prompt) => prompt.id === promptParam) ?? promptData.prompts[0] ?? null;

  const runsByEngine: Partial<Record<EngineId, RunDTO[]>> = {};
  if (selectedPrompt) {
    const db = getDb();
    const runRows = await db
      .select()
      .from(runs)
      .where(eq(runs.promptId, selectedPrompt.id))
      .orderBy(desc(runs.executedAt), desc(runs.id))
      .limit(80);

    const mentionRows =
      runRows.length > 0
        ? await db
            .select()
            .from(mentions)
            .where(
              inArray(
                mentions.runId,
                runRows.map((row) => row.id),
              ),
            )
        : [];

    const mentionsByRun = new Map<string, RunMentionDTO[]>();
    for (const mention of mentionRows) {
      const list = mentionsByRun.get(mention.runId) ?? [];
      list.push({
        brandName: mention.brandName,
        isPrimaryBrand: mention.isPrimaryBrand,
        position: mention.position,
        sentiment: mention.sentiment as Sentiment,
        snippet: mention.snippet,
      });
      mentionsByRun.set(mention.runId, list);
    }

    for (const row of runRows) {
      const engine = row.engine as EngineId;
      const bucket = runsByEngine[engine] ?? [];
      if (bucket.length >= 2) continue;
      bucket.push({
        id: row.id,
        engine,
        rawResponse: row.rawResponse,
        citations: row.citations ?? [],
        latencyMs: row.latencyMs,
        tokenCost: row.tokenCost,
        executedAt: row.executedAt.toISOString(),
        mentions: mentionsByRun.get(row.id) ?? [],
      });
      runsByEngine[engine] = bucket;
    }
  }

  return {
    brandName: active.brandName,
    brandNames: [active.brandName, ...active.aliases],
    competitorNames: active.competitors,
    prompts: promptData.prompts,
    selectedPrompt,
    runsByEngine,
  };
}

export interface ReportData {
  report: {
    id: string;
    slug: string;
    dateRange: string;
    summaryMarkdown: string;
    createdAt: Date;
  };
  brand: { name: string; domain: string };
  workspaceName: string;
  promptCount: number;
  window: { start: Date; end: Date; days: Date[] };
  summary: RunSummary;
  brandNames: string[];
  leaderboard: BrandLeaderboardRow[];
  sources: CitationSourceRow[];
  sovSeries: SovPoint[];
  runs: RunLike[];
}

/** Snapshot data for a public report: the 14 UTC days ending on the report's creation date. */
export const getReportData = cache(async (slug: string): Promise<ReportData | null> => {
  const db = getDb();
  const [row] = await db
    .select({ report: reports, brand: brands, workspace: workspaces })
    .from(reports)
    .innerJoin(brands, eq(reports.brandId, brands.id))
    .innerJoin(workspaces, eq(brands.workspaceId, workspaces.id))
    .where(eq(reports.slug, slug))
    .limit(1);

  if (!row) return null;

  const window = buildReportWindow(row.report.createdAt);
  const [runRows, promptCountRows] = await Promise.all([
    loadBrandRuns(row.brand.id, window.start, window.end),
    db
      .select({ value: count() })
      .from(prompts)
      .where(eq(prompts.brandId, row.brand.id)),
  ]);

  const brandNames = brandNamesFor({
    name: row.brand.name,
    competitors: row.brand.competitors ?? [],
  });
  const summary = summarizeRuns(runRows, row.brand.name);

  return {
    report: {
      id: row.report.id,
      slug: row.report.slug,
      dateRange: row.report.dateRange,
      summaryMarkdown: row.report.summaryMarkdown,
      createdAt: row.report.createdAt,
    },
    brand: { name: row.brand.name, domain: row.brand.domain },
    workspaceName: row.workspace.name,
    promptCount: Number(promptCountRows[0]?.value ?? 0),
    window,
    summary,
    brandNames,
    leaderboard: buildBrandLeaderboard(runRows, brandNames, row.brand.name),
    sources: buildCitationSources(runRows, row.brand.domain),
    sovSeries: buildSovSeries(runRows, brandNames, window.days),
    runs: runRows,
  };
});

export interface ReportListItem {
  slug: string;
  title: string;
  dateRange: string;
  createdAt: string;
  createdAtLabel: string;
}

/** Split the leading markdown H1 from a report body ("# Title\n..."). */
export function splitMarkdownTitle(markdown: string): { title: string | null; body: string } {
  const match = /^\s*#\s+(.+?)\s*(?:\r?\n|$)/.exec(markdown);
  if (!match) return { title: null, body: markdown };
  return {
    title: match[1]?.trim() ?? null,
    body: markdown.slice(match[0].length).replace(/^\s+/, ''),
  };
}

export async function getReportsPageData(): Promise<{
  brandName: string;
  reports: ReportListItem[];
} | null> {
  const active = await getActiveBrand();
  if (!active) return null;

  const db = getDb();
  const rows = await db
    .select()
    .from(reports)
    .where(eq(reports.brandId, active.brandId))
    .orderBy(desc(reports.createdAt));

  return {
    brandName: active.brandName,
    reports: rows.map((report) => {
      const { title } = splitMarkdownTitle(report.summaryMarkdown);
      return {
        slug: report.slug,
        title: title ?? `${active.brandName} — AI Visibility Report`,
        dateRange: report.dateRange,
        createdAt: report.createdAt.toISOString(),
        createdAtLabel: new Intl.DateTimeFormat('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(report.createdAt),
      };
    }),
  };
}
