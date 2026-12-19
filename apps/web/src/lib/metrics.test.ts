import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addUtcDays,
  buildBrandLeaderboard,
  buildCitationSources,
  buildDailyKpiSeries,
  buildEngineBreakdown,
  buildReportWindow,
  buildSovSeries,
  buildWindows,
  classifySource,
  computeKpis,
  filterRunsByWindow,
  summarizeRuns,
  utcDayStart,
  type RunLike,
} from './metrics';

function run(overrides: Partial<RunLike> & { id: string }): RunLike {
  return {
    promptId: 'prompt-1',
    engine: 'chatgpt',
    executedAt: new Date('2026-12-18T09:00:00.000Z'),
    citations: [],
    latencyMs: 1200,
    tokenCost: 0.01,
    mentions: [],
    ...overrides,
  };
}

const primary = (position: number | null, sentiment: 'positive' | 'neutral' | 'negative') => ({
  brandName: 'Northstar Studio',
  isPrimaryBrand: true,
  position,
  sentiment,
});

const competitor = (brandName: string, position: number | null) => ({
  brandName,
  isPrimaryBrand: false,
  position,
  sentiment: 'neutral' as const,
});

test('summarizeRuns computes SOV, rank, sentiment and citation metrics', () => {
  const runs: RunLike[] = [
    run({
      id: 'a',
      citations: ['https://northstarstudio.co/case-studies/atlas-ledger/', 'https://clutch.co/agencies/web-design'],
      mentions: [primary(1, 'positive'), competitor('Brightline Agency', 2)],
    }),
    run({
      id: 'b',
      citations: ['https://northstarstudio.co/case-studies/atlas-ledger', 'https://www.reddit.com/r/smallbusiness/comments/1'],
      mentions: [competitor('Brightline Agency', 1), competitor('Cobalt Works', 2)],
    }),
    run({
      id: 'c',
      citations: [],
      mentions: [primary(3, 'negative'), competitor('Cobalt Works', 1)],
    }),
  ];

  const summary = summarizeRuns(runs, 'Northstar Studio');
  assert.equal(summary.runCount, 3);
  assert.equal(summary.mentionCount, 6);
  assert.equal(summary.primaryMentions, 2);
  assert.equal(summary.primaryRunCount, 2);
  assert.ok(Math.abs(summary.shareOfVoice - (2 / 6) * 100) < 1e-9);
  assert.ok(Math.abs(summary.mentionCoverage - (2 / 3) * 100) < 1e-9);
  assert.equal(summary.averageRank, 2);
  assert.equal(summary.positiveCount, 1);
  assert.equal(summary.positiveRate, 50);
  assert.equal(summary.citationCount, 4);
  assert.equal(summary.uniqueCitationCount, 3);
  assert.equal(summary.uniqueDomainCount, 3);

  const empty = summarizeRuns([], 'Northstar Studio');
  assert.equal(empty.shareOfVoice, 0);
  assert.equal(empty.averageRank, null);
  assert.equal(empty.positiveRate, 0);
});

test('buildWindows creates adjacent 7-day KPI windows and a 14-day chart window', () => {
  const now = new Date('2026-12-18T15:30:00.000Z');
  const windows = buildWindows(now);

  assert.equal(windows.kpiEnd.toISOString(), '2026-12-19T00:00:00.000Z');
  assert.equal(windows.kpiStart.toISOString(), '2026-12-12T00:00:00.000Z');
  assert.equal(windows.prevEnd.toISOString(), windows.kpiStart.toISOString());
  assert.equal(windows.prevStart.toISOString(), '2026-12-05T00:00:00.000Z');
  assert.equal(windows.chartStart.toISOString(), windows.prevStart.toISOString());
  assert.equal(windows.chartEnd.toISOString(), windows.kpiEnd.toISOString());
  assert.equal(windows.days.length, 14);
  assert.equal(windows.days[0]?.toISOString(), '2026-12-05T00:00:00.000Z');
  assert.equal(windows.days[13]?.toISOString(), '2026-12-18T00:00:00.000Z');

  const reportWindow = buildReportWindow(new Date('2026-12-18T23:10:00.000Z'));
  assert.equal(reportWindow.start.toISOString(), '2026-12-05T00:00:00.000Z');
  assert.equal(reportWindow.end.toISOString(), '2026-12-19T00:00:00.000Z');
});

test('filterRunsByWindow, computeKpis and KPI deltas handle missing previous data', () => {
  const runs: RunLike[] = [
    run({
      id: 'old',
      executedAt: new Date('2026-12-08T10:00:00.000Z'),
      citations: ['https://a.com'],
      mentions: [primary(2, 'neutral'), competitor('Brightline Agency', 1)],
    }),
    run({
      id: 'new',
      executedAt: new Date('2026-12-17T10:00:00.000Z'),
      citations: ['https://a.com', 'https://b.com'],
      mentions: [primary(1, 'positive'), competitor('Brightline Agency', 2)],
    }),
  ];

  const windows = buildWindows(new Date('2026-12-18T12:00:00.000Z'));
  const current = summarizeRuns(filterRunsByWindow(runs, windows.kpiStart, windows.kpiEnd));
  const previous = summarizeRuns(filterRunsByWindow(runs, windows.prevStart, windows.prevEnd));
  const kpis = computeKpis(current, previous);

  assert.equal(kpis.shareOfVoice.delta, 0);
  assert.equal(kpis.averageRank.delta, -1);
  assert.equal(kpis.totalCitations.delta, 1);
  assert.equal(kpis.positiveSentiment.delta, 100);

  const noPrevious = computeKpis(current, summarizeRuns([]));
  assert.equal(noPrevious.shareOfVoice.delta, null);
  assert.equal(noPrevious.shareOfVoice.previous, null);
});

test('buildDailyKpiSeries and buildSovSeries aggregate mentions per UTC day', () => {
  const days = [new Date('2026-12-17T00:00:00.000Z'), new Date('2026-12-18T00:00:00.000Z')];
  const runs: RunLike[] = [
    run({
      id: 'd1',
      executedAt: new Date('2026-12-17T09:00:00.000Z'),
      citations: ['https://a.com', 'https://b.com'],
      mentions: [primary(2, 'positive'), competitor('Brightline Agency', 1), competitor('Cobalt Works', 3)],
    }),
    run({
      id: 'd2',
      executedAt: new Date('2026-12-18T09:00:00.000Z'),
      citations: ['https://c.com'],
      mentions: [primary(1, 'negative'), competitor('Brightline Agency', 2)],
    }),
  ];

  const daily = buildDailyKpiSeries(runs, days);
  assert.equal(daily.length, 2);
  assert.equal(daily[0]?.citations, 2);
  assert.ok(Math.abs((daily[0]?.shareOfVoice ?? 0) - (100 / 3)) < 0.01);
  assert.equal(daily[0]?.averageRank, 2);
  assert.equal(daily[0]?.positiveRate, 100);
  assert.equal(daily[1]?.shareOfVoice, 50);
  assert.equal(daily[1]?.averageRank, 1);
  assert.equal(daily[1]?.positiveRate, 0);

  const sov = buildSovSeries(runs, ['Northstar Studio', 'Brightline Agency', 'Cobalt Works'], days);
  assert.equal(sov[0]?.totalMentions, 3);
  assert.equal(sov[0]?.['Northstar Studio'], 33.33);
  assert.equal(sov[1]?.['Northstar Studio'], 50);
  assert.equal(sov[1]?.['Brightline Agency'], 50);
  assert.equal(sov[1]?.['Cobalt Works'], 0);

  // Days with no runs report zeros instead of nulls.
  const empty = buildSovSeries([], ['Northstar Studio'], [addUtcDays(utcDayStart(new Date()), 0)]);
  assert.equal(empty[0]?.['Northstar Studio'], 0);
});

test('citation sources group by host, classify owned/directory/community, and sort by count', () => {
  assert.equal(classifySource('northstarstudio.co', 'northstarstudio.co'), 'owned');
  assert.equal(classifySource('blog.northstarstudio.co', 'https://www.northstarstudio.co/'), 'owned');
  assert.equal(classifySource('clutch.co', 'northstarstudio.co'), 'directory');
  assert.equal(classifySource('www.reddit.com', 'northstarstudio.co'), 'community');
  assert.equal(classifySource('www.forbes.com', 'northstarstudio.co'), 'editorial');
  assert.equal(classifySource('notclutch.co', 'northstarstudio.co'), 'editorial');

  const runs: RunLike[] = [
    run({
      id: 'r1',
      citations: [
        'https://northstarstudio.co/case-studies/atlas-ledger',
        'https://www.reddit.com/r/smallbusiness/comments/1',
        'https://clutch.co/agencies/web-design',
      ],
    }),
    run({
      id: 'r2',
      citations: ['https://northstarstudio.co/case-studies/atlas-ledger', 'https://clutch.co/agencies/web-design'],
    }),
    run({ id: 'r3', citations: ['https://not a url'] }),
  ];

  const sources = buildCitationSources(runs, 'northstarstudio.co');
  assert.deepEqual(
    sources.map((source) => [source.host, source.citations, source.category]),
    [
      ['clutch.co', 2, 'directory'],
      ['northstarstudio.co', 2, 'owned'],
      ['reddit.com', 1, 'community'],
    ],
  );
  assert.equal(sources[1]?.topUrl, 'https://northstarstudio.co/case-studies/atlas-ledger');
  assert.equal(sources[1]?.uniqueUrls, 1);
  assert.ok(Math.abs(sources[0]!.share - 40) < 1e-9);
});

test('brand leaderboard and engine breakdown summarize the tracked set', () => {
  const runs: RunLike[] = [
    run({
      id: 'r1',
      engine: 'chatgpt',
      mentions: [primary(1, 'positive'), competitor('Brightline Agency', 2)],
    }),
    run({
      id: 'r2',
      engine: 'perplexity',
      mentions: [competitor('Brightline Agency', 1), competitor('Cobalt Works', 2)],
    }),
  ];

  const leaderboard = buildBrandLeaderboard(
    runs,
    ['Northstar Studio', 'Brightline Agency', 'Cobalt Works'],
    'Northstar Studio',
  );
  assert.equal(leaderboard.length, 3);
  assert.equal(leaderboard[0]?.name, 'Brightline Agency');
  assert.equal(leaderboard[0]?.mentions, 2);
  assert.equal(leaderboard[0]?.averagePosition, 1.5);
  const own = leaderboard.find((row) => row.name === 'Northstar Studio');
  assert.equal(own?.isPrimary, true);
  assert.equal(own?.shareOfVoice, 25);
  assert.equal(own?.mentionCoverage, 50);

  const engines = buildEngineBreakdown(runs);
  assert.equal(engines.length, 4);
  const chatgpt = engines.find((row) => row.engine === 'chatgpt');
  assert.equal(chatgpt?.runCount, 1);
  assert.equal(chatgpt?.mentionCoverage, 100);
  assert.equal(chatgpt?.averageRank, 1);
  assert.equal(chatgpt?.shareOfVoice, 50);
  const gemini = engines.find((row) => row.engine === 'gemini');
  assert.equal(gemini?.runCount, 0);
  assert.equal(gemini?.averageRank, null);
});
