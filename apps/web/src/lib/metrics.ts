import type { EngineId, PromptIntent, Sentiment } from './engines';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const KPI_WINDOW_DAYS = 7;
export const CHART_WINDOW_DAYS = 14;

export interface MentionLike {
  brandName: string;
  isPrimaryBrand: boolean;
  position: number | null;
  sentiment: Sentiment;
  snippet?: string;
}

export interface RunLike {
  id: string;
  promptId: string;
  engine: EngineId;
  executedAt: Date;
  citations: readonly string[];
  latencyMs: number;
  tokenCost: number;
  mentions: readonly MentionLike[];
  prompt?: {
    queryText: string;
    intent: PromptIntent;
  };
}

export interface RunSummary {
  runCount: number;
  mentionCount: number;
  primaryMentions: number;
  primaryRunCount: number;
  /** Primary-brand mentions ÷ all tracked brand mentions. */
  shareOfVoice: number;
  /** Runs mentioning the primary brand ÷ all runs. */
  mentionCoverage: number;
  averageRank: number | null;
  positiveCount: number;
  positiveRate: number;
  citationCount: number;
  uniqueCitationCount: number;
  uniqueDomainCount: number;
  totalTokenCost: number;
  averageLatencyMs: number;
}

export function utcDayStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const dayLabelFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function formatDayLabel(date: Date): string {
  return dayLabelFormatter.format(date);
}

export interface ReportingWindows {
  /** 7-day KPI window: [kpiStart, kpiEnd). */
  kpiStart: Date;
  kpiEnd: Date;
  /** Prior 7-day comparison window: [prevStart, prevEnd). */
  prevStart: Date;
  prevEnd: Date;
  /** 14-day chart window: [chartStart, chartEnd). */
  chartStart: Date;
  chartEnd: Date;
  days: Date[];
}

export function buildWindows(now: Date): ReportingWindows {
  const today = utcDayStart(now);
  const kpiEnd = addUtcDays(today, 1);
  const kpiStart = addUtcDays(today, -(KPI_WINDOW_DAYS - 1));
  const prevEnd = kpiStart;
  const prevStart = addUtcDays(kpiStart, -KPI_WINDOW_DAYS);
  const days = Array.from({ length: CHART_WINDOW_DAYS }, (_, index) =>
    addUtcDays(prevStart, index),
  );
  return {
    kpiStart,
    kpiEnd,
    prevStart,
    prevEnd,
    chartStart: prevStart,
    chartEnd: kpiEnd,
    days,
  };
}

/** Snapshot window for a report generated on `createdAt`: the 14 UTC days ending that day. */
export function buildReportWindow(createdAt: Date): { start: Date; end: Date; days: Date[] } {
  const day = utcDayStart(createdAt);
  const start = addUtcDays(day, -(CHART_WINDOW_DAYS - 1));
  const end = addUtcDays(day, 1);
  const days = Array.from({ length: CHART_WINDOW_DAYS }, (_, index) => addUtcDays(start, index));
  return { start, end, days };
}

export function filterRunsByWindow(
  runs: readonly RunLike[],
  start: Date,
  end: Date,
): RunLike[] {
  const startMs = start.getTime();
  const endMs = end.getTime();
  return runs.filter((run) => {
    const time = run.executedAt.getTime();
    return time >= startMs && time < endMs;
  });
}

export function summarizeRuns(runs: readonly RunLike[], _primaryBrandName?: string): RunSummary {
  let mentionCount = 0;
  let primaryMentions = 0;
  let primaryRunCount = 0;
  let positiveCount = 0;
  let rankSum = 0;
  let rankedMentions = 0;
  let citationCount = 0;
  let totalTokenCost = 0;
  let latencySum = 0;
  const uniqueCitations = new Set<string>();
  const uniqueDomains = new Set<string>();

  for (const run of runs) {
    let runHasPrimary = false;
    for (const mention of run.mentions) {
      mentionCount += 1;
      if (mention.isPrimaryBrand) {
        primaryMentions += 1;
        runHasPrimary = true;
        if (mention.sentiment === 'positive') positiveCount += 1;
        if (mention.position !== null) {
          rankSum += mention.position;
          rankedMentions += 1;
        }
      }
    }
    if (runHasPrimary) primaryRunCount += 1;

    citationCount += run.citations.length;
    for (const citation of run.citations) {
      uniqueCitations.add(citation.replace(/\/$/, '').toLowerCase());
      try {
        uniqueDomains.add(new URL(citation).hostname.replace(/^www\./i, '').toLowerCase());
      } catch {
        // Ignore malformed URLs.
      }
    }
    totalTokenCost += run.tokenCost;
    latencySum += run.latencyMs;
  }

  const runCount = runs.length;
  return {
    runCount,
    mentionCount,
    primaryMentions,
    primaryRunCount,
    shareOfVoice: mentionCount === 0 ? 0 : (primaryMentions / mentionCount) * 100,
    mentionCoverage: runCount === 0 ? 0 : (primaryRunCount / runCount) * 100,
    averageRank: rankedMentions === 0 ? null : rankSum / rankedMentions,
    positiveCount,
    positiveRate: primaryMentions === 0 ? 0 : (positiveCount / primaryMentions) * 100,
    citationCount,
    uniqueCitationCount: uniqueCitations.size,
    uniqueDomainCount: uniqueDomains.size,
    totalTokenCost,
    averageLatencyMs: runCount === 0 ? 0 : latencySum / runCount,
  };
}

export interface KpiSet {
  shareOfVoice: { value: number; previous: number | null; delta: number | null };
  averageRank: { value: number | null; previous: number | null; delta: number | null };
  totalCitations: { value: number; previous: number | null; delta: number | null };
  positiveSentiment: { value: number; previous: number | null; delta: number | null };
}

/** KPI values for the current window plus deltas against the previous window. */
export function computeKpis(current: RunSummary, previous: RunSummary): KpiSet {
  const hasPrevious = previous.runCount > 0;
  const prevRank = previous.averageRank;
  const currRank = current.averageRank;

  return {
    shareOfVoice: {
      value: current.shareOfVoice,
      previous: hasPrevious ? previous.shareOfVoice : null,
      delta: hasPrevious ? current.shareOfVoice - previous.shareOfVoice : null,
    },
    averageRank: {
      value: currRank,
      previous: hasPrevious ? prevRank : null,
      delta:
        hasPrevious && currRank !== null && prevRank !== null
          ? currRank - prevRank
          : null,
    },
    totalCitations: {
      value: current.citationCount,
      previous: hasPrevious ? previous.citationCount : null,
      delta: hasPrevious ? current.citationCount - previous.citationCount : null,
    },
    positiveSentiment: {
      value: current.positiveRate,
      previous: hasPrevious ? previous.positiveRate : null,
      delta: hasPrevious ? current.positiveRate - previous.positiveRate : null,
    },
  };
}

export interface DailyKpiPoint {
  date: string;
  label: string;
  shareOfVoice: number | null;
  averageRank: number | null;
  citations: number;
  positiveRate: number | null;
  runCount: number;
}

/** Day-by-day KPI values used for card sparklines and the trend chart. */
export function buildDailyKpiSeries(runs: readonly RunLike[], days: readonly Date[]): DailyKpiPoint[] {
  return days.map((day) => {
    const start = utcDayStart(day);
    const end = addUtcDays(start, 1);
    const dayRuns = filterRunsByWindow(runs, start, end);
    const summary = summarizeRuns(dayRuns);
    return {
      date: utcDateKey(start),
      label: formatDayLabel(start),
      shareOfVoice: summary.primaryMentions === 0 ? null : summary.shareOfVoice,
      averageRank: summary.averageRank,
      citations: summary.citationCount,
      positiveRate: summary.primaryMentions === 0 ? null : summary.positiveRate,
      runCount: summary.runCount,
    };
  });
}

export interface SovPoint {
  date: string;
  label: string;
  totalMentions: number;
  [brand: string]: string | number;
}

/**
 * Daily share of voice per tracked brand: brand mentions ÷ tracked-brand mentions that day.
 * Days without mentions report 0 so lines stay continuous.
 */
export function buildSovSeries(
  runs: readonly RunLike[],
  brandNames: readonly string[],
  days: readonly Date[],
): SovPoint[] {
  const canonical = new Map(brandNames.map((name) => [name.trim().toLowerCase(), name]));

  const dayBrandCounts = new Map<string, Map<string, number>>();
  for (const run of runs) {
    const key = utcDateKey(run.executedAt);
    let counts = dayBrandCounts.get(key);
    if (!counts) {
      counts = new Map();
      dayBrandCounts.set(key, counts);
    }
    for (const mention of run.mentions) {
      const brand = canonical.get(mention.brandName.trim().toLowerCase());
      if (!brand) continue;
      counts.set(brand, (counts.get(brand) ?? 0) + 1);
    }
  }

  return days.map((day) => {
    const date = utcDayStart(day);
    const key = utcDateKey(date);
    const counts = dayBrandCounts.get(key) ?? new Map<string, number>();
    let total = 0;
    for (const brand of brandNames) total += counts.get(brand) ?? 0;

    const point: SovPoint = {
      date: key,
      label: formatDayLabel(date),
      totalMentions: total,
    };
    for (const brand of brandNames) {
      const count = counts.get(brand) ?? 0;
      point[brand] = total === 0 ? 0 : Number(((count / total) * 100).toFixed(2));
    }
    return point;
  });
}

export interface BrandLeaderboardRow {
  name: string;
  isPrimary: boolean;
  mentions: number;
  shareOfVoice: number;
  mentionCoverage: number;
  averagePosition: number | null;
}

export function buildBrandLeaderboard(
  runs: readonly RunLike[],
  brandNames: readonly string[],
  primaryBrandName: string,
): BrandLeaderboardRow[] {
  const canonical = new Map(brandNames.map((name) => [name.trim().toLowerCase(), name]));
  const stats = new Map<
    string,
    { mentions: number; runs: Set<string>; positions: number[]; isPrimary: boolean }
  >();
  for (const name of brandNames) {
    stats.set(name, { mentions: 0, runs: new Set(), positions: [], isPrimary: name === primaryBrandName });
  }

  for (const run of runs) {
    for (const mention of run.mentions) {
      const name = canonical.get(mention.brandName.trim().toLowerCase());
      if (!name) continue;
      const entry = stats.get(name);
      if (!entry) continue;
      entry.mentions += 1;
      entry.runs.add(run.id);
      if (mention.position !== null) entry.positions.push(mention.position);
      if (mention.isPrimaryBrand) entry.isPrimary = true;
    }
  }

  let totalMentions = 0;
  for (const entry of stats.values()) totalMentions += entry.mentions;

  const runCount = runs.length;
  return [...stats.entries()]
    .map(([name, entry]) => ({
      name,
      isPrimary: entry.isPrimary,
      mentions: entry.mentions,
      shareOfVoice: totalMentions === 0 ? 0 : (entry.mentions / totalMentions) * 100,
      mentionCoverage: runCount === 0 ? 0 : (entry.runs.size / runCount) * 100,
      averagePosition:
        entry.positions.length === 0
          ? null
          : entry.positions.reduce((sum, value) => sum + value, 0) / entry.positions.length,
    }))
    .sort((a, b) => {
      if (b.shareOfVoice !== a.shareOfVoice) return b.shareOfVoice - a.shareOfVoice;
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

export type SourceCategory = 'owned' | 'directory' | 'community' | 'editorial';

export const SOURCE_CATEGORY_META: Record<SourceCategory, { label: string; chipClass: string }> = {
  owned: { label: 'Owned', chipClass: 'bg-accent-soft text-accent-deep border-accent/20' },
  directory: { label: 'Directory', chipClass: 'bg-blue-soft text-blue-deep border-blue/20' },
  community: { label: 'Community', chipClass: 'bg-positive-soft text-positive-deep border-positive/20' },
  editorial: { label: 'Editorial', chipClass: 'bg-paper-2 text-ink-2 border-line-strong' },
};

const COMMUNITY_DOMAINS = [
  'reddit.com',
  'linkedin.com',
  'x.com',
  'twitter.com',
  'youtube.com',
  'quora.com',
  'news.ycombinator.com',
  'medium.com',
  'facebook.com',
  'stackoverflow.com',
  'producthunt.com',
  'discord.com',
  'github.com',
];

const DIRECTORY_DOMAINS = [
  'clutch.co',
  'g2.com',
  'capterra.com',
  'trustpilot.com',
  'yelp.com',
  'goodfirms.co',
  'designrush.co',
  'sortlist.com',
  'crunchbase.com',
  'glassdoor.com',
  'upwork.com',
  'bark.com',
  'expertise.com',
  'threebestrated.com',
  'thumbtack.com',
  'angi.com',
  'houzz.com',
];

function matchesDomain(host: string, domains: readonly string[]): boolean {
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function classifySource(host: string, brandDomain: string): SourceCategory {
  const normalizedHost = host.toLowerCase().replace(/^www\./, '');
  const normalizedBrand = brandDomain
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '');

  if (
    normalizedBrand &&
    (normalizedHost === normalizedBrand || normalizedHost.endsWith(`.${normalizedBrand}`))
  ) {
    return 'owned';
  }
  if (matchesDomain(normalizedHost, COMMUNITY_DOMAINS)) return 'community';
  if (matchesDomain(normalizedHost, DIRECTORY_DOMAINS)) return 'directory';
  return 'editorial';
}

export interface CitationSourceRow {
  host: string;
  citations: number;
  /** Share of all citation occurrences in the window. */
  share: number;
  category: SourceCategory;
  topUrl: string;
  uniqueUrls: number;
}

/** Aggregate citations across runs by hostname, ranked by citation count. */
export function buildCitationSources(
  runs: readonly RunLike[],
  brandDomain: string,
): CitationSourceRow[] {
  const hosts = new Map<string, { count: number; urls: Map<string, number> }>();
  let totalCitationOccurrences = 0;

  for (const run of runs) {
    for (const rawUrl of run.citations) {
      let host: string;
      try {
        host = new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
      } catch {
        continue;
      }
      if (!host) continue;
      totalCitationOccurrences += 1;
      let entry = hosts.get(host);
      if (!entry) {
        entry = { count: 0, urls: new Map() };
        hosts.set(host, entry);
      }
      entry.count += 1;
      entry.urls.set(rawUrl, (entry.urls.get(rawUrl) ?? 0) + 1);
    }
  }

  return [...hosts.entries()]
    .map(([host, entry]) => {
      let topUrl = '';
      let topCount = -1;
      for (const [url, count] of entry.urls) {
        if (count > topCount) {
          topUrl = url;
          topCount = count;
        }
      }
      return {
        host,
        citations: entry.count,
        share:
          totalCitationOccurrences === 0
            ? 0
            : (entry.count / totalCitationOccurrences) * 100,
        category: classifySource(host, brandDomain),
        topUrl,
        uniqueUrls: entry.urls.size,
      };
    })
    .sort((a, b) => b.citations - a.citations || a.host.localeCompare(b.host));
}

export interface EngineBreakdownRow {
  engine: EngineId;
  runCount: number;
  mentionCoverage: number;
  averageRank: number | null;
  positiveRate: number;
  shareOfVoice: number;
}

export function buildEngineBreakdown(runs: readonly RunLike[]): EngineBreakdownRow[] {
  const engines: EngineId[] = ['chatgpt', 'perplexity', 'gemini', 'claude'];
  return engines.map((engine) => {
    const engineRuns = runs.filter((run) => run.engine === engine);
    const summary = summarizeRuns(engineRuns);
    return {
      engine,
      runCount: summary.runCount,
      mentionCoverage: summary.mentionCoverage,
      averageRank: summary.averageRank,
      positiveRate: summary.positiveRate,
      shareOfVoice: summary.shareOfVoice,
    };
  });
}
