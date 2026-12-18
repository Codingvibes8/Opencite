import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { count } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './client';
import * as schema from './schema';
import { brands, mentions, prompts, reports, runs, workspaces } from './schema';
import { seedDatabase } from './seed';

test('migrations and seed produce a complete 14-day dataset', async () => {
  const client = new PGlite();
  const db = drizzle(client, { schema });

  try {
    await migrate(db, { migrationsFolder: resolve(import.meta.dirname, '../drizzle') });

    const summary = await seedDatabase(db as unknown as Database);

    assert.equal(summary.promptCount, 5);
    assert.equal(summary.runCount, 280);
    assert.equal(summary.mentionCount, 840);
    assert.equal(summary.reportSlug, 'northstar-studio-ai-visibility');
    assert.ok(summary.primaryMentionCount > 100, 'primary brand should be mentioned often');

    const [workspaceCount] = await db.select({ value: count() }).from(workspaces);
    const [brandCount] = await db.select({ value: count() }).from(brands);
    const [promptCount] = await db.select({ value: count() }).from(prompts);
    const [runCount] = await db.select({ value: count() }).from(runs);
    const [mentionCount] = await db.select({ value: count() }).from(mentions);
    const [reportCount] = await db.select({ value: count() }).from(reports);

    assert.equal(workspaceCount?.value, 1);
    assert.equal(brandCount?.value, 1);
    assert.equal(promptCount?.value, 5);
    assert.equal(runCount?.value, 280);
    assert.equal(mentionCount?.value, 840);
    assert.equal(reportCount?.value, 1);

    const allPrompts = await db.select().from(prompts);
    assert.ok(allPrompts.every((prompt) => prompt.engines.length === 4));
    assert.deepEqual(
      new Set(allPrompts.map((prompt) => prompt.intent)),
      new Set(['transactional', 'informational', 'comparison']),
    );

    const allRuns = await db.select().from(runs);
    assert.equal(new Set(allRuns.map((run) => run.engine)).size, 4);
    assert.ok(allRuns.every((run) => run.rawResponse.length > 100));
    assert.ok(allRuns.every((run) => run.citations.length >= 2));
    assert.ok(allRuns.every((run) => run.latencyMs > 0));
    assert.ok(allRuns.every((run) => run.tokenCost > 0));

    const distinctUtcDays = new Set(
      allRuns.map((run) => run.executedAt.toISOString().slice(0, 10)),
    );
    assert.equal(distinctUtcDays.size, 14);

    const allMentions = await db.select().from(mentions);
    const primaryMentions = allMentions.filter((mention) => mention.isPrimaryBrand);
    assert.equal(primaryMentions.length, summary.primaryMentionCount);
    assert.ok(primaryMentions.every((mention) => mention.position !== null));
    assert.ok(allMentions.every((mention) => mention.snippet.length > 20));
    assert.deepEqual(
      new Set(allMentions.filter((mention) => !mention.isPrimaryBrand).map((m) => m.brandName)),
      new Set(['Brightline Agency', 'Cobalt Works', 'Harbor & Pine']),
    );

    const [report] = await db.select().from(reports);
    assert.ok(report);
    assert.match(report.summaryMarkdown, /# Northstar Studio — AI Visibility Brief/);
    assert.match(report.summaryMarkdown, /## Share of voice/);
    assert.match(report.summaryMarkdown, /## Recommended next actions/);

    // Re-seeding must remain idempotent.
    const secondSummary = await seedDatabase(db as unknown as Database);
    const [secondRunCount] = await db.select({ value: count() }).from(runs);
    assert.equal(secondSummary.runCount, 280);
    assert.equal(secondRunCount?.value, 280);
  } finally {
    await client.close();
  }
});
