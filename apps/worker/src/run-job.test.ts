import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { brands, mentions, prompts, runs, workspaces, type Database } from '@opencite/db';
import type { EngineRunResult } from '@opencite/engines';
import type { ExtractionOutput } from '@opencite/extractor';
import { JobManager } from './job-manager';
import { planRunTargets } from './planner';
import { executeRunTargets, type RunJobDeps } from './run-job';
import { parseRunRequestBody } from './server';
import { findBrandSnippet } from './snippet';

const MIGRATIONS_FOLDER = resolve(import.meta.dirname, '../../../packages/db/drizzle');

async function createTestDb(): Promise<{ db: Database; close: () => Promise<void> }> {
  const client = new PGlite();
  const pgliteDb = drizzle(client, {
    schema: { brands, mentions, prompts, runs, workspaces },
  });
  await migrate(pgliteDb, { migrationsFolder: MIGRATIONS_FOLDER });
  return {
    db: pgliteDb as unknown as Database,
    close: async () => {
      await client.close();
    },
  };
}

const BRAND = {
  name: 'Northstar Studio',
  domain: 'northstarstudio.co',
  aliases: ['Northstar'],
  competitors: ['Brightline Agency', 'Cobalt Works'],
};

async function setupFixture(db: Database): Promise<{ brandId: string; promptIds: string[] }> {
  const [workspace] = await db
    .insert(workspaces)
    .values({ name: 'Test Workspace' })
    .returning({ id: workspaces.id });
  assert.ok(workspace);

  const [brand] = await db
    .insert(brands)
    .values({ workspaceId: workspace.id, ...BRAND })
    .returning({ id: brands.id });
  assert.ok(brand);

  const inserted = await db
    .insert(prompts)
    .values([
      {
        brandId: brand.id,
        queryText: 'best web design agency in Austin',
        intent: 'transactional',
        engines: ['chatgpt', 'perplexity'],
        schedule: 'daily',
      },
      {
        brandId: brand.id,
        queryText: 'how much does a website redesign cost',
        intent: 'informational',
        engines: ['claude'],
        schedule: 'weekly',
      },
      {
        brandId: brand.id,
        queryText: 'top SaaS website design agencies',
        intent: 'comparison',
        engines: ['gemini', 'chatgpt'],
        schedule: 'daily',
      },
    ])
    .returning({ id: prompts.id });

  return { brandId: brand.id, promptIds: inserted.map((row) => row.id) };
}

const SAMPLE_RESPONSE = [
  'These teams stand out for this brief:',
  '1. **Brightline Agency** — a brand-led Austin agency.',
  '2. **Northstar Studio** — conversion-focused UX with strong case studies.',
  'Sources:',
  '[1] https://northstarstudio.co/case-studies/atlas-ledger',
  '[2] https://clutch.co/agencies/web-design',
].join('\n');

function fakeEngineResult(overrides: Partial<EngineRunResult> = {}): EngineRunResult {
  return {
    engine: 'chatgpt',
    model: 'test-model',
    rawResponse: SAMPLE_RESPONSE,
    citations: ['https://northstarstudio.co/case-studies/atlas-ledger'],
    latencyMs: 1234,
    tokenCost: 0.0123,
    usage: { inputTokens: 100, outputTokens: 80, totalTokens: 180 },
    ...overrides,
  };
}

const SAMPLE_EXTRACTION: ExtractionOutput = {
  primaryBrandMentioned: true,
  rankPosition: 2,
  sentiment: 'positive',
  citedUrls: ['https://northstarstudio.co/case-studies/atlas-ledger', 'https://clutch.co/agencies/web-design'],
  competitorsMentioned: [
    {
      name: 'Brightline Agency',
      position: 1,
      sentiment: 'positive',
      snippet: 'Brightline Agency is a brand-led Austin agency.',
    },
  ],
};

function createDeps(db: Database, overrides: Partial<RunJobDeps> = {}): RunJobDeps {
  return {
    db,
    extractor: { provider: 'openai', apiKey: 'test-extractor-key' },
    engineApiKeys: {
      chatgpt: 'test-openai-key',
      perplexity: 'test-perplexity-key',
      gemini: 'test-gemini-key',
      claude: undefined,
    },
    concurrency: 2,
    now: () => new Date('2026-12-18T12:00:00.000Z'),
    extract: async () => SAMPLE_EXTRACTION,
    ...overrides,
  };
}

test('findBrandSnippet prefers the line naming the brand and strips markdown', () => {
  const snippet = findBrandSnippet(SAMPLE_RESPONSE, ['Northstar Studio', 'Northstar']);
  assert.equal(snippet, 'Northstar Studio — conversion-focused UX with strong case studies.');

  const fallback = findBrandSnippet('Short intro.\n\nA longer paragraph that explains the answer in enough detail for a reader.', [
    'Absent Brand',
  ]);
  assert.match(fallback, /longer paragraph/);
});

test('executeRunTargets runs engines, extracts mentions, persists runs, and isolates failures', async () => {
  const fixture = await createTestDb();
  try {
    const { brandId, promptIds } = await setupFixture(fixture.db);
    const firstPromptId = promptIds[0];
    assert.ok(firstPromptId);

    const targets = await planRunTargets(fixture.db, {
      mode: 'selected',
      promptIds: [firstPromptId],
      now: new Date('2026-12-18T12:00:00.000Z'),
    });
    // Prompt 1 only targets chatgpt + perplexity.
    assert.deepEqual(
      targets.map((target) => target.engine),
      ['chatgpt', 'perplexity'],
    );
    assert.equal(targets[0]?.brand.name, BRAND.name);
    assert.equal(targets[0]?.brand.id, brandId);

    const started: string[] = [];
    const deps = createDeps(fixture.db, {
      engineApiKeys: {
        chatgpt: 'test-openai-key',
        perplexity: undefined,
        gemini: 'test-gemini-key',
        claude: undefined,
      },
      runEngine: async ({ engine, queryText }) => {
        assert.equal(queryText, 'best web design agency in Austin');
        return fakeEngineResult({ engine });
      },
    });

    const results = await executeRunTargets(targets, deps, {
      onStart: (target) => started.push(target.engine),
    });

    assert.deepEqual([...started].sort(), ['chatgpt', 'perplexity']);

    const chatgpt = results.find((result) => result.engine === 'chatgpt');
    const perplexity = results.find((result) => result.engine === 'perplexity');
    assert.equal(chatgpt?.status, 'ok');
    assert.equal(chatgpt?.brandMentioned, true);
    assert.equal(chatgpt?.rankPosition, 2);
    assert.ok(chatgpt?.runId);
    assert.equal(perplexity?.status, 'skipped');
    assert.match(perplexity?.error ?? '', /PERPLEXITY_API_KEY/);

    const runRows = await fixture.db.select().from(runs);
    assert.equal(runRows.length, 1);
    const run = runRows[0];
    assert.ok(run);
    assert.equal(run.id, chatgpt?.runId);
    assert.equal(run.engine, 'chatgpt');
    assert.equal(run.latencyMs, 1234);
    assert.equal(run.tokenCost, 0.0123);
    assert.deepEqual(run.citations, [
      'https://northstarstudio.co/case-studies/atlas-ledger',
      'https://clutch.co/agencies/web-design',
    ]);
    assert.equal(run.executedAt.toISOString(), '2026-12-18T12:00:00.000Z');
    assert.equal(run.promptId, firstPromptId);

    const mentionRows = await fixture.db.select().from(mentions).where(eq(mentions.runId, run.id));
    assert.equal(mentionRows.length, 2);

    const primary = mentionRows.find((mention) => mention.isPrimaryBrand);
    assert.ok(primary);
    assert.equal(primary.brandName, BRAND.name);
    assert.equal(primary.position, 2);
    assert.equal(primary.sentiment, 'positive');
    assert.match(primary.snippet, /Northstar Studio — conversion-focused UX/);

    const competitor = mentionRows.find((mention) => !mention.isPrimaryBrand);
    assert.ok(competitor);
    assert.equal(competitor.brandName, 'Brightline Agency');
    assert.equal(competitor.position, 1);
    assert.match(competitor.snippet, /brand-led Austin agency/);

    // Brand filter and fixture sanity.
    const brandTargets = await planRunTargets(fixture.db, { mode: 'all', brandId });
    assert.equal(brandTargets.length, 5);
    const unrelatedTargets = await planRunTargets(fixture.db, {
      mode: 'all',
      brandId: '00000000-0000-0000-0000-000000000000',
    });
    assert.equal(unrelatedTargets.length, 0);
  } finally {
    await fixture.close();
  }
});

test('executeRunTargets records engine failures and partial extractions without losing raw responses', async () => {
  const fixture = await createTestDb();
  try {
    const { promptIds } = await setupFixture(fixture.db);
    const thirdPromptId = promptIds[2];
    assert.ok(thirdPromptId);

    const targets = await planRunTargets(fixture.db, {
      mode: 'selected',
      promptIds: [thirdPromptId],
      now: new Date('2026-12-18T12:00:00.000Z'),
    });
    assert.deepEqual(
      targets.map((target) => target.engine),
      ['chatgpt', 'gemini'],
    );

    const deps = createDeps(fixture.db, {
      runEngine: async ({ engine }) => {
        if (engine === 'gemini') throw new Error('Gemini request failed: 429 rate limit');
        return fakeEngineResult({ engine });
      },
      extract: async () => {
        throw new Error('Extraction model returned invalid JSON');
      },
    });

    const results = await executeRunTargets(targets, deps);
    const byEngine = new Map(results.map((result) => [result.engine, result]));

    assert.equal(byEngine.get('gemini')?.status, 'failed');
    assert.match(byEngine.get('gemini')?.error ?? '', /429 rate limit/);

    const chatgpt = byEngine.get('chatgpt');
    assert.equal(chatgpt?.status, 'partial');
    assert.match(chatgpt?.error ?? '', /invalid JSON/);
    assert.ok(chatgpt?.runId);

    const runRows = await fixture.db.select().from(runs);
    assert.equal(runRows.length, 1, 'raw response is still saved when extraction fails');
    assert.equal(runRows[0]?.id, chatgpt?.runId);

    const mentionRows = await fixture.db.select().from(mentions);
    assert.equal(mentionRows.length, 0);

    // Without an extractor key every saved run is partial as well.
    const partial = await executeRunTargets(
      targets.filter((target) => target.engine === 'chatgpt'),
      createDeps(fixture.db, {
        extractor: null,
        runEngine: async ({ engine }) => fakeEngineResult({ engine }),
      }),
    );
    assert.equal(partial[0]?.status, 'partial');
    assert.match(partial[0]?.error ?? '', /no extraction key is configured/);
  } finally {
    await fixture.close();
  }
});

test('planRunTargets due mode respects daily and weekly cadences per engine', async () => {
  const fixture = await createTestDb();
  try {
    const { promptIds } = await setupFixture(fixture.db);
    const [dailyPrompt, weeklyPrompt, otherDailyPrompt] = promptIds;
    assert.ok(dailyPrompt && weeklyPrompt && otherDailyPrompt);

    const now = new Date('2026-12-18T12:00:00.000Z');
    const insertRun = (promptId: string, engine: 'chatgpt' | 'claude' | 'gemini', executedAt: Date) =>
      fixture.db.insert(runs).values({
        promptId,
        engine,
        rawResponse: 'response',
        citations: [],
        latencyMs: 100,
        tokenCost: 0,
        executedAt,
      });

    await insertRun(dailyPrompt, 'chatgpt', new Date('2026-12-18T08:00:00.000Z'));
    await insertRun(weeklyPrompt, 'claude', new Date('2026-12-15T08:00:00.000Z')); // 3 days ago
    await insertRun(otherDailyPrompt, 'gemini', new Date('2026-12-17T23:59:00.000Z')); // yesterday

    const due = await planRunTargets(fixture.db, { mode: 'due', now });
    assert.deepEqual(
      due.map((target) => `${target.promptId}:${target.engine}`),
      [
        `${dailyPrompt}:perplexity`, // perplexity never ran
        `${otherDailyPrompt}:chatgpt`, // chatgpt never ran on prompt 3
        `${otherDailyPrompt}:gemini`, // last run was yesterday (before today's cutoff)
      ],
    );

    // Everything on the weekly prompt is skipped: 3 days < 7 day cadence.
    assert.ok(!due.some((target) => target.promptId === weeklyPrompt));

    // 8 days later the weekly prompt is due again, but the daily prompt already ran that day.
    const nextWeek = new Date('2026-12-23T09:00:00.000Z');
    const laterDue = await planRunTargets(fixture.db, { mode: 'due', now: nextWeek });
    assert.ok(laterDue.some((target) => target.promptId === weeklyPrompt && target.engine === 'claude'));

    // mode "all" ignores cadence and returns every prompt × engine pair.
    const all = await planRunTargets(fixture.db, { mode: 'all', now });
    assert.equal(all.length, 5);
    assert.deepEqual(await planRunTargets(fixture.db, { mode: 'selected', promptIds: [] }), []);
  } finally {
    await fixture.close();
  }
});

test('JobManager runs a selected job to completion and reports progress', async () => {
  const fixture = await createTestDb();
  try {
    const { brandId, promptIds } = await setupFixture(fixture.db);
    const secondPromptId = promptIds[1];
    assert.ok(secondPromptId);

    const manager = new JobManager({
      db: fixture.db,
      concurrency: 1,
      now: () => new Date('2026-12-18T12:00:00.000Z'),
      deps: {
        extractor: { provider: 'openai', apiKey: 'test-extractor-key' },
        engineApiKeys: {
          chatgpt: 'key',
          perplexity: undefined,
          gemini: 'key',
          claude: 'key',
        },
        runEngine: async ({ engine }) => fakeEngineResult({ engine }),
        extract: async () => SAMPLE_EXTRACTION,
      },
    });

    // Weekly prompt with only claude configured → one target, ok.
    const first = manager.start({ mode: 'selected', promptIds: [secondPromptId], brandId });
    assert.equal(first.started, true);
    assert.equal(first.job.status, 'running');
    assert.equal(manager.isRunning(), true);

    const finished = await first.done;
    assert.equal(finished.status, 'completed');
    assert.equal(finished.total, 1);
    assert.equal(finished.completed, 1);
    assert.equal(finished.succeeded, 1);
    assert.equal(finished.failed, 0);
    assert.equal(finished.results[0]?.engine, 'claude');
    assert.equal(finished.results[0]?.status, 'ok');
    assert.deepEqual(finished.current, []);
    assert.equal(manager.isRunning(), false);
    assert.equal(manager.getJob(finished.id)?.status, 'completed');
    assert.equal(manager.listJobs().length, 1);

    // Due-mode job: everything already ran or has no runs yet → remaining never-run engines run.
    const due = manager.start({ mode: 'due' });
    const dueFinished = await due.done;
    assert.equal(dueFinished.status, 'completed');
    // perplexity has no key → skipped, the rest have never run → ok.
    assert.ok(dueFinished.results.every((result) => result.engine !== 'claude' || result.status === 'ok'));
    assert.ok(dueFinished.skipped >= 1);
    assert.equal(dueFinished.completed, dueFinished.total);
  } finally {
    await fixture.close();
  }
});

test('parseRunRequestBody validates modes, prompt ids, and defaults', () => {
  const id = '11111111-1111-4111-8111-111111111111';

  assert.deepEqual(parseRunRequestBody(undefined), { mode: 'all' });
  assert.deepEqual(parseRunRequestBody({ promptIds: [id, id] }), {
    mode: 'selected',
    promptIds: [id],
  });
  assert.deepEqual(parseRunRequestBody({ mode: 'due' }), { mode: 'due' });
  assert.deepEqual(parseRunRequestBody({ mode: 'all', promptIds: [id] }), {
    mode: 'selected',
    promptIds: [id],
  });

  assert.throws(() => parseRunRequestBody({ mode: 'selected' }), /at least one prompt id/);
  assert.throws(() => parseRunRequestBody({ promptIds: ['not-a-uuid'] }), /invalid id/);
  assert.throws(() => parseRunRequestBody({ mode: 'weekly' }), /mode must be one of/);
  assert.throws(() => parseRunRequestBody(['nope']), /JSON object/);
});
