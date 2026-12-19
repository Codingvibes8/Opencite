import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReportCsv, buildReportCsvFromRuns, csvEscape, REPORT_CSV_HEADERS, toCsv } from './csv';
import type { RunLike } from './metrics';

test('csvEscape quotes commas, quotes and newlines', () => {
  assert.equal(csvEscape('plain'), 'plain');
  assert.equal(csvEscape('Clutch, G2'), '"Clutch, G2"');
  assert.equal(csvEscape('Say "hello"'), '"Say ""hello"""');
  assert.equal(csvEscape('line 1\nline 2'), '"line 1\nline 2"');
  assert.equal(csvEscape(true), 'Yes');
  assert.equal(csvEscape(false), 'No');
  assert.equal(csvEscape(null), '');
  assert.equal(csvEscape(undefined), '');
  assert.equal(csvEscape(42), '42');
});

test('toCsv joins rows with CRLF and a trailing newline', () => {
  assert.equal(toCsv([['a', 'b'], [1, 'x,y']]), 'a,b\r\n1,"x,y"\r\n');
});

test('buildReportCsv writes headers and one row per run', () => {
  const csv = buildReportCsv([
    {
      prompt: 'best agency, Austin',
      intent: 'transactional',
      engine: 'chatgpt',
      executedAt: new Date('2026-12-18T09:00:00.000Z'),
      brandMentioned: true,
      rankPosition: 2,
      sentiment: 'positive',
      competitors: ['Brightline Agency (#1)', 'Cobalt Works (#3)'],
      citations: ['https://a.com/x', 'https://b.com/y'],
      brandSnippet: 'Northstar Studio is a "strong" pick.',
      latencyMs: 1234.6,
      tokenCost: 0.012345,
    },
  ]);

  const lines = csv.split('\r\n');
  assert.equal(lines[0], REPORT_CSV_HEADERS.join(','));
  assert.equal(
    lines[1],
    [
      '"best agency, Austin"',
      'transactional',
      'chatgpt',
      '2026-12-18T09:00:00.000Z',
      'Yes',
      '2',
      'positive',
      'Brightline Agency (#1); Cobalt Works (#3)',
      'https://a.com/x https://b.com/y',
      '"Northstar Studio is a ""strong"" pick."',
      '1235',
      '0.012345',
    ].join(','),
  );
  assert.equal(lines[2], '');
});

test('buildReportCsvFromRuns maps mentions and sorts by prompt then time', () => {
  const runs: RunLike[] = [
    {
      id: 'run-2',
      promptId: 'p1',
      engine: 'perplexity',
      executedAt: new Date('2026-12-18T10:00:00.000Z'),
      citations: ['https://northstarstudio.co/a'],
      latencyMs: 2000,
      tokenCost: 0.02,
      mentions: [
        { brandName: 'Brightline Agency', isPrimaryBrand: false, position: 1, sentiment: 'neutral', snippet: 'Brightline is good.' },
      ],
      prompt: { queryText: 'beta prompt', intent: 'comparison' },
    },
    {
      id: 'run-1',
      promptId: 'p1',
      engine: 'chatgpt',
      executedAt: new Date('2026-12-18T09:00:00.000Z'),
      citations: [],
      latencyMs: 1000,
      tokenCost: 0.01,
      mentions: [
        { brandName: 'Northstar Studio', isPrimaryBrand: true, position: 2, sentiment: 'positive', snippet: 'Northstar Studio is great.' },
      ],
      prompt: { queryText: 'alpha prompt', intent: 'transactional' },
    },
  ];

  const csv = buildReportCsvFromRuns(runs);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.match(lines[1] ?? '', /^alpha prompt,transactional,chatgpt,2026-12-18T09:00:00.000Z,Yes,2,positive,,,Northstar Studio is great\.,1000,0\.010000$/);
  assert.match(lines[2] ?? '', /^beta prompt,comparison,perplexity,2026-12-18T10:00:00.000Z,No,,,Brightline Agency \(#1\),https:\/\/northstarstudio\.co\/a,,2000,0\.020000$/);
});
