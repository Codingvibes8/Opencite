import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDatabaseConnection, type Database } from './client';
import {
  brands,
  mentions,
  prompts,
  reports,
  runs,
  workspaces,
  type EngineId,
  type NewMention,
  type NewPrompt,
  type NewReport,
  type NewRun,
  type PromptIntent,
  type PromptSchedule,
  type Sentiment,
} from './schema';

loadEnv({ path: resolve(import.meta.dirname, '../../../.env') });
loadEnv({ path: resolve(import.meta.dirname, '../../../.env.local'), override: true });
loadEnv();

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 14;

const primaryBrand = {
  name: 'Northstar Studio',
  domain: 'northstarstudio.co',
  aliases: ['Northstar', 'Northstar Digital'],
  competitors: ['Brightline Agency', 'Cobalt Works', 'Harbor & Pine'],
} as const;

interface PromptSeed {
  queryText: string;
  intent: PromptIntent;
  schedule: PromptSchedule;
  engines: EngineId[];
  topic: string;
  primaryProbability: number;
}

const promptSeeds: PromptSeed[] = [
  {
    queryText: 'best web design agency for local service businesses in Austin',
    intent: 'transactional',
    schedule: 'daily',
    engines: ['chatgpt', 'perplexity', 'gemini', 'claude'],
    topic: 'a conversion-focused website for a local service business',
    primaryProbability: 0.68,
  },
  {
    queryText: 'Northstar Studio vs Brightline Agency for a B2B SaaS website redesign',
    intent: 'comparison',
    schedule: 'daily',
    engines: ['chatgpt', 'perplexity', 'gemini', 'claude'],
    topic: 'a B2B SaaS website redesign',
    primaryProbability: 0.74,
  },
  {
    queryText: 'how much does a small business website redesign cost in 2026',
    intent: 'informational',
    schedule: 'weekly',
    engines: ['chatgpt', 'perplexity', 'gemini', 'claude'],
    topic: 'planning a small business website redesign budget',
    primaryProbability: 0.43,
  },
  {
    queryText: 'top SaaS website design agencies for B2B companies',
    intent: 'comparison',
    schedule: 'weekly',
    engines: ['chatgpt', 'perplexity', 'gemini', 'claude'],
    topic: 'SaaS website design for a B2B product team',
    primaryProbability: 0.62,
  },
  {
    queryText: 'who should I hire to improve my SaaS landing page conversion rate',
    intent: 'transactional',
    schedule: 'daily',
    engines: ['chatgpt', 'perplexity', 'gemini', 'claude'],
    topic: 'improving SaaS landing page conversion rates',
    primaryProbability: 0.58,
  },
];

const competitorProfiles: Record<string, string> = {
  'Brightline Agency':
    'a brand-led Austin agency known for polished storytelling, launch campaigns, and strong local references',
  'Cobalt Works':
    'a product-marketing studio that pairs conversion strategy with reusable design systems and analytics',
  'Harbor & Pine':
    'a boutique team focused on premium hospitality and local service brands with hands-on senior support',
};

const citationPool = [
  'https://northstarstudio.co/case-studies/atlas-ledger',
  'https://northstarstudio.co/insights/saas-redesign-guide',
  'https://clutch.co/agencies/web-design',
  'https://www.g2.com/categories/website-design',
  'https://www.reddit.com/r/smallbusiness/comments/1c8x2a/agency_recommendations/',
  'https://www.forbes.com/advisor/business/website-cost/',
  'https://www.shopify.com/blog/website-redesign-cost',
  'https://www.hubspot.com/resources/website-redesign-checklist',
  'https://www.linkedin.com/pulse/what-b2b-buyers-want-from-saas-websites',
  'https://www.nngroup.com/articles/b2b-website-conversion/',
];

const engineBaseLatency: Record<EngineId, number> = {
  chatgpt: 1900,
  perplexity: 2400,
  gemini: 1450,
  claude: 2200,
};

const enginePricePerMillion: Record<EngineId, { input: number; output: number }> = {
  chatgpt: { input: 0.4, output: 1.6 },
  perplexity: { input: 1, output: 1 },
  gemini: { input: 0.3, output: 2.5 },
  claude: { input: 3, output: 15 },
};

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    const current = copy[index];
    const swap = copy[swapIndex];
    if (current !== undefined && swap !== undefined) {
      copy[index] = swap;
      copy[swapIndex] = current;
    }
  }
  return copy;
}

function pickSentiment(rng: () => number, positiveBias: number): Sentiment {
  const draw = rng();
  if (draw < positiveBias) return 'positive';
  if (draw < positiveBias + (1 - positiveBias) * 0.78) return 'neutral';
  return 'negative';
}

function primarySnippet(sentiment: Sentiment, topic: string): string {
  switch (sentiment) {
    case 'positive':
      return `Northstar Studio pairs conversion-focused UX with local SEO, and its recent case studies show clear lead-volume gains for ${topic}.`;
    case 'neutral':
      return `Northstar Studio is a capable mid-market choice for ${topic}, though buyers should confirm timeline, budget fit, and senior staffing directly.`;
    case 'negative':
      return `Northstar Studio appears in some roundups for ${topic}, but public reviews and recent case studies are too thin to rank it confidently.`;
  }
}

function competitorSnippet(name: string, topic: string): string {
  const profile = competitorProfiles[name] ?? 'an established agency with relevant B2B references';
  return `${name} is a credible option for ${topic}; it is ${profile}.`;
}

function engineIntro(engine: EngineId): string {
  switch (engine) {
    case 'chatgpt':
      return "If I were choosing, I'd shortlist these teams for this brief:";
    case 'perplexity':
      return 'Based on recent agency directories, case studies, and client reviews, these are the most frequently recommended options:';
    case 'gemini':
      return 'Here are several agencies worth evaluating for this request:';
    case 'claude':
      return 'A sensible shortlist would balance relevant experience, conversion outcomes, and budget fit. I would start with these options:';
  }
}

interface RankedEntry {
  name: string;
  isPrimary: boolean;
  position: number;
  sentiment: Sentiment;
  snippet: string;
}

function buildRawResponse(
  engine: EngineId,
  promptText: string,
  entries: RankedEntry[],
  citations: string[],
): string {
  const numbered = entries
    .map((entry) => {
      const sourceNumber = citations.length > 0 ? ((entry.position - 1) % citations.length) + 1 : 0;
      const marker = engine === 'perplexity' && sourceNumber > 0 ? ` [${sourceNumber}]` : '';
      return `${entry.position}. **${entry.name}** — ${entry.snippet}${marker}`;
    })
    .join('\n');

  const sources = citations.map((citation, index) => `[${index + 1}] ${citation}`).join('\n');

  const closing: Record<EngineId, string> = {
    chatgpt:
      'Before hiring, ask for two references in the same industry, a written scope tied to conversion goals, and a clear handoff plan.',
    perplexity:
      'Pricing varies with page count, copywriting, and integrations, so request fixed-scope proposals from at least three shortlisted firms.',
    gemini:
      'I would compare the shortlist on relevant case studies, projected timeline, and who will actually do the work rather than only on visual style.',
    claude:
      'The right choice depends on budget and urgency: prioritize teams that can show measurable outcomes from comparable engagements and explain how they will measure the redesign.',
  };

  const searchNote =
    engine === 'perplexity'
      ? `Search grounding: evaluated live web results for “${promptText}” and cited ${citations.length} sources inline.`
      : null;

  return [
    engineIntro(engine),
    numbered,
    closing[engine],
    ...(searchNote ? [searchNote] : []),
    '',
    'Sources:',
    sources,
  ].join('\n\n');
}

function chooseCitations(
  rng: () => number,
  engine: EngineId,
  primaryIsPositive: boolean,
): string[] {
  const countByEngine: Record<EngineId, number> = {
    chatgpt: 2,
    perplexity: 4,
    gemini: 3,
    claude: 2,
  };

  const mustInclude: string[] = [];
  if (primaryIsPositive && rng() > 0.35) {
    mustInclude.push(citationPool[0] as string);
  }

  const baseCount = countByEngine[engine];
  const extra = rng() > 0.55 ? 1 : 0;
  const targetCount = Math.min(baseCount + extra, citationPool.length);
  const remaining = shuffle(
    citationPool.filter((url) => !mustInclude.includes(url)),
    rng,
  ).slice(0, Math.max(targetCount - mustInclude.length, 0));

  return shuffle([...mustInclude, ...remaining], rng);
}

function formatDateLabel(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function estimateTokenCost(engine: EngineId, promptText: string, rawResponse: string): number {
  const inputTokens = Math.ceil((promptText.length + 420) / 4);
  const outputTokens = Math.ceil(rawResponse.length / 4);
  const price = enginePricePerMillion[engine];
  return Number(((inputTokens * price.input + outputTokens * price.output) / 1_000_000).toFixed(6));
}

function buildReportMarkdown(input: {
  primaryMentionCount: number;
  totalMentionCount: number;
  totalRuns: number;
  primaryRunCount: number;
  averagePrimaryPosition: number | null;
  positivePrimaryRate: number;
  citationsCount: number;
  competitorStats: { name: string; mentions: number; averagePosition: number | null }[];
  dateRange: string;
}): string {
  const shareOfVoice =
    input.totalMentionCount === 0 ? 0 : (input.primaryMentionCount / input.totalMentionCount) * 100;
  const mentionCoverage =
    input.totalRuns === 0 ? 0 : (input.primaryRunCount / input.totalRuns) * 100;
  const topCompetitor = [...input.competitorStats].sort((a, b) => b.mentions - a.mentions)[0];
  const rankText =
    input.averagePrimaryPosition === null
      ? 'not ranked'
      : `position ${input.averagePrimaryPosition.toFixed(1)} on average`;

  const competitorRows = input.competitorStats
    .map(
      (competitor) =>
        `| ${competitor.name} | ${competitor.mentions} | ${
          competitor.averagePosition === null ? '—' : competitor.averagePosition.toFixed(1)
        } |`,
    )
    .join('\n');

  return `# Northstar Studio — AI Visibility Brief

**Reporting window:** ${input.dateRange}  
**Prompts monitored:** ${promptSeeds.length} across ChatGPT, Perplexity, Gemini, and Claude

## Executive summary

Northstar Studio appeared in **${input.primaryRunCount} of ${input.totalRuns} AI answers (${mentionCoverage.toFixed(1)}% mention coverage)** and captured **${shareOfVoice.toFixed(1)}% share of voice** across all tracked brand mentions. When recommended, the studio averaged **${rankText}**, with positive sentiment in **${(input.positivePrimaryRate * 100).toFixed(1)}%** of primary-brand mentions.

${topCompetitor ? `**${topCompetitor.name}** is the most visible competitor in the dataset with ${topCompetitor.mentions} mentions.` : ''} The strongest momentum is on comparison and local-service prompts, where conversion-focused case studies are being picked up most often.

## Share of voice

| Metric | Result |
| --- | ---: |
| Share of voice | ${shareOfVoice.toFixed(1)}% |
| Mention coverage | ${mentionCoverage.toFixed(1)}% |
| Average rank position | ${input.averagePrimaryPosition === null ? '—' : input.averagePrimaryPosition.toFixed(1)} |
| Positive sentiment | ${(input.positivePrimaryRate * 100).toFixed(1)}% |
| Citations reviewed | ${input.citationsCount} |

## Competitor watch

| Brand | Mentions | Avg. position |
| --- | ---: | ---: |
${competitorRows}

## What is driving visibility

- **Comparison prompts convert best.** The “Northstar Studio vs Brightline Agency” query produces the highest recommendation rate and the strongest average placement.
- **Owned case studies are doing the citation work.** The Atlas Ledger case study and the SaaS redesign guide are the most frequently referenced Northstar URLs.
- **Directory and community sources shape the shortlist.** Clutch, G2, and Reddit threads provide the factual grounding engines use to assemble vendor lists.
- **Budget-intent prompts are the weakest surface.** Cost-focused answers mention Northstar less consistently and skew toward neutral sentiment.

## Recommended next actions

1. Publish a transparent pricing and engagement-model page to improve inclusion in cost-intent answers.
2. Refresh the Atlas Ledger case study with quantified before/after conversion metrics and a clear scope section.
3. Add two B2B SaaS references to Clutch and G2, then verify that both profiles use the same positioning language as the website.
4. Create a comparison page that addresses the Brightline Agency evaluation criteria directly, without disparaging the competitor.
5. Re-run the five tracked prompts weekly and watch average position on the cost and landing-page conversion queries.

---
*Generated from ${input.totalRuns} tracked AI runs. OpenCite reports are read-only snapshots; share this page with clients as a live link.*`;
}

export interface SeedSummary {
  workspaceId: string;
  brandId: string;
  brandName: string;
  promptCount: number;
  runCount: number;
  mentionCount: number;
  primaryMentionCount: number;
  reportSlug: string;
}

/**
 * Replace all application data with the deterministic 14-day demo dataset.
 * Accepts any Drizzle Postgres database (postgres.js, node-postgres, PGlite).
 */
export async function seedDatabase(db: Database): Promise<SeedSummary> {
  return db.transaction(async (tx) => {
    await tx.delete(mentions);
    await tx.delete(runs);
    await tx.delete(reports);
    await tx.delete(prompts);
    await tx.delete(brands);
    await tx.delete(workspaces);

    const [workspace] = await tx
      .insert(workspaces)
      .values({
        name: 'Northstar Studio',
        plan: 'pro',
      })
      .returning({ id: workspaces.id });

    if (!workspace) throw new Error('Failed to insert seed workspace.');

    const [brand] = await tx
      .insert(brands)
      .values({
        workspaceId: workspace.id,
        name: primaryBrand.name,
        domain: primaryBrand.domain,
        aliases: [...primaryBrand.aliases],
        competitors: [...primaryBrand.competitors],
      })
      .returning({ id: brands.id });

    if (!brand) throw new Error('Failed to insert seed brand.');

    const promptRows = await tx
      .insert(prompts)
      .values(
        promptSeeds.map((prompt): NewPrompt => ({
          brandId: brand.id,
          queryText: prompt.queryText,
          intent: prompt.intent,
          engines: prompt.engines,
          schedule: prompt.schedule,
        })),
      )
      .returning({ id: prompts.id, queryText: prompts.queryText });

    const promptIdByText = new Map(promptRows.map((row) => [row.queryText, row.id]));
    const todayUtc = new Date();
    const endOfWindow = new Date(
      Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), todayUtc.getUTCDate()),
    );
    const startOfWindow = new Date(endOfWindow.getTime() - (HISTORY_DAYS - 1) * DAY_MS);

    const runRows: NewRun[] = [];
    const mentionRows: NewMention[] = [];
    const primaryStats = {
      runsWithPrimary: 0,
      primaryMentions: 0,
      totalMentions: 0,
      positions: [] as number[],
      positive: 0,
    };
    const competitorStats = new Map<string, { mentions: number; positions: number[] }>();

    for (const name of primaryBrand.competitors) {
      competitorStats.set(name, { mentions: 0, positions: [] });
    }

    for (let dayIndex = 0; dayIndex < HISTORY_DAYS; dayIndex += 1) {
      const dayDate = new Date(startOfWindow.getTime() + dayIndex * DAY_MS);
      const progress = dayIndex / (HISTORY_DAYS - 1);

      promptSeeds.forEach((promptSeed, promptIndex) => {
        const promptId = promptIdByText.get(promptSeed.queryText);
        if (!promptId) throw new Error(`Missing prompt id for "${promptSeed.queryText}".`);

        promptSeed.engines.forEach((engine, engineIndex) => {
          const rng = mulberry32(
            hashString(`${dayIndex}:${promptIndex}:${engine}:${promptSeed.queryText}`),
          );
          const executedAt = new Date(
            dayDate.getTime() + (8 + promptIndex) * 60 * 60 * 1000 + engineIndex * 7 * 60 * 1000,
          );

          const inclusionProbability = Math.min(
            promptSeed.primaryProbability + 0.14 * progress,
            0.92,
          );
          const primaryMentioned = rng() < inclusionProbability;

          const primarySentiment = pickSentiment(rng, 0.7 + 0.08 * progress);
          const selectedCompetitors = shuffle(primaryBrand.competitors, rng).slice(
            0,
            primaryMentioned ? 2 : 3,
          );

          const primaryEntry: RankedEntry | null = primaryMentioned
            ? {
                name: primaryBrand.name,
                isPrimary: true,
                position: 0,
                sentiment: primarySentiment,
                snippet: primarySnippet(primarySentiment, promptSeed.topic),
              }
            : null;

          const competitorEntries: RankedEntry[] = selectedCompetitors.map((name) => ({
            name,
            isPrimary: false,
            position: 0,
            sentiment: pickSentiment(rng, 0.56),
            snippet: competitorSnippet(name, promptSeed.topic),
          }));

          const ranked = shuffle(
            primaryEntry ? [primaryEntry, ...competitorEntries] : competitorEntries,
            rng,
          ).map((entry, index) => ({ ...entry, position: index + 1 }));

          const citations = chooseCitations(rng, engine, primaryEntry?.sentiment === 'positive');
          const rawResponse = buildRawResponse(engine, promptSeed.queryText, ranked, citations);
          const latencyMs = Math.round(
            engineBaseLatency[engine] * (0.78 + rng() * 0.55) + rawResponse.length * 0.18,
          );
          const tokenCost = estimateTokenCost(engine, promptSeed.queryText, rawResponse);
          const runId = crypto.randomUUID();

          runRows.push({
            id: runId,
            promptId,
            engine,
            rawResponse,
            citations,
            latencyMs,
            tokenCost,
            executedAt,
          });

          for (const entry of ranked) {
            const mention: NewMention = {
              id: crypto.randomUUID(),
              runId,
              brandName: entry.name,
              isPrimaryBrand: entry.isPrimary,
              position: entry.position,
              sentiment: entry.sentiment,
              snippet: entry.snippet,
            };
            mentionRows.push(mention);

            primaryStats.totalMentions += 1;

            if (entry.isPrimary) {
              primaryStats.primaryMentions += 1;
              primaryStats.positions.push(entry.position);
              if (entry.sentiment === 'positive') primaryStats.positive += 1;
            } else if (entry.name in competitorProfiles) {
              const stats = competitorStats.get(entry.name);
              if (stats) {
                stats.mentions += 1;
                stats.positions.push(entry.position);
              }
            }
          }
        });
      });
    }

    // Count runs containing the primary brand once per run (not per mention).
    const runsWithPrimaryIds = new Set(
      mentionRows.filter((mention) => mention.isPrimaryBrand).map((mention) => mention.runId),
    );
    primaryStats.runsWithPrimary = runsWithPrimaryIds.size;

    await tx.insert(runs).values(runRows);
    await tx.insert(mentions).values(mentionRows);

    const dateRange = `${formatDateLabel(startOfWindow)} – ${formatDateLabel(endOfWindow)}, ${endOfWindow.getUTCFullYear()}`;
    const averagePrimaryPosition =
      primaryStats.positions.length === 0
        ? null
        : primaryStats.positions.reduce((sum, position) => sum + position, 0) /
          primaryStats.positions.length;
    const positivePrimaryRate =
      primaryStats.primaryMentions === 0 ? 0 : primaryStats.positive / primaryStats.primaryMentions;
    const citationCount = runRows.reduce((sum, run) => sum + (run.citations?.length ?? 0), 0);

    const report: NewReport = {
      brandId: brand.id,
      slug: 'northstar-studio-ai-visibility',
      dateRange,
      summaryMarkdown: buildReportMarkdown({
        primaryMentionCount: primaryStats.primaryMentions,
        totalMentionCount: primaryStats.totalMentions,
        totalRuns: runRows.length,
        primaryRunCount: runsWithPrimaryIds.size,
        averagePrimaryPosition,
        positivePrimaryRate,
        citationsCount: citationCount,
        competitorStats: [...competitorStats.entries()].map(([name, stats]) => ({
          name,
          mentions: stats.mentions,
          averagePosition:
            stats.positions.length === 0
              ? null
              : stats.positions.reduce((sum, position) => sum + position, 0) /
                stats.positions.length,
        })),
        dateRange,
      }),
    };

    await tx.insert(reports).values(report);

    const summary: SeedSummary = {
      workspaceId: workspace.id,
      brandId: brand.id,
      brandName: primaryBrand.name,
      promptCount: promptRows.length,
      runCount: runRows.length,
      mentionCount: mentionRows.length,
      primaryMentionCount: primaryStats.primaryMentions,
      reportSlug: report.slug,
    };

    return summary;
  });
}

async function main(): Promise<void> {
  const connection = createDatabaseConnection();

  try {
    const summary = await seedDatabase(connection.db);
    console.log(
      [
        'OpenCite seed complete.',
        `  Workspace: ${summary.workspaceId}`,
        `  Brand: ${summary.brandName} (${summary.brandId})`,
        `  Prompts: ${summary.promptCount}`,
        `  Runs: ${summary.runCount}`,
        `  Mentions: ${summary.mentionCount}`,
        `  Primary-brand mentions: ${summary.primaryMentionCount}`,
        `  Public report: /r/${summary.reportSlug}`,
      ].join('\n'),
    );
  } finally {
    await connection.close();
  }
}

const entryPath = process.argv[1];
const isEntryPoint =
  entryPath !== undefined && import.meta.url === pathToFileURL(resolve(entryPath)).href;

if (isEntryPoint) {
  main().catch((error: unknown) => {
    console.error('OpenCite seed failed:', error);
    process.exitCode = 1;
  });
}
