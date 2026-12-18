import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LanguageModelUsage } from 'ai';
import {
  EngineError,
  getConfiguredEngines,
  getEngineConfiguration,
  normalizeCitations,
  runEnginePrompt,
} from './index';
import { extractUrlsFromText, finalizeEngineResult, resolveEngineModel } from './utils';

function usage(inputTokens: number, outputTokens: number): LanguageModelUsage {
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    inputTokenDetails: {
      noCacheTokens: inputTokens,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    },
    outputTokenDetails: {
      textTokens: outputTokens,
      reasoningTokens: 0,
    },
  };
}

test('normalizeCitations keeps valid http(s) URLs, strips fragments, and dedupes', () => {
  const urls = normalizeCitations([
    'https://example.com/report/?utm_source=ai#section',
    'https://example.com/report/?utm_source=ai',
    'http://Example.com/Case-Study/.',
    '<https://example.org/a>',
    'ftp://example.com/file.pdf',
    'javascript:alert(1)',
    '/relative/path',
    'not a url',
  ]);

  assert.deepEqual(urls, [
    'https://example.com/report/?utm_source=ai',
    'http://example.com/Case-Study/',
    'https://example.org/a',
  ]);
});

test('extractUrlsFromText handles markdown links, punctuation, and repeated URLs', () => {
  const urls = extractUrlsFromText(
    'See [the case study](https://northstarstudio.co/work/atlas) and https://clutch.co/profile/northstar.',
  );

  assert.deepEqual(urls, [
    'https://northstarstudio.co/work/atlas',
    'https://clutch.co/profile/northstar',
  ]);
});

test('finalizeEngineResult combines provider sources with text URLs and estimates cost', () => {
  const result = finalizeEngineResult({
    engine: 'chatgpt',
    model: 'gpt-6.1-sol',
    text: 'Northstar Studio is a strong pick. Read more at https://northstarstudio.co/insights/guide.',
    sources: [
      { sourceType: 'url', url: 'https://clutch.co/agencies/web-design' },
      { sourceType: 'url', url: 'https://northstarstudio.co/insights/guide#top' },
      { sourceType: 'document', url: undefined },
    ],
    usage: usage(1_000, 500),
    startedAt: performance.now() - 25,
  });

  assert.equal(result.engine, 'chatgpt');
  assert.equal(result.model, 'gpt-6.1-sol');
  assert.deepEqual(result.citations, [
    'https://clutch.co/agencies/web-design',
    'https://northstarstudio.co/insights/guide',
  ]);
  assert.equal(result.usage.totalTokens, 1500);
  assert.equal(result.tokenCost, 0.007);
  assert.ok(result.latencyMs >= 20);
});

test('finalizeEngineResult prefers actual Perplexity cost metadata', () => {
  const result = finalizeEngineResult({
    engine: 'perplexity',
    model: 'low',
    text: 'A grounded answer with a source.',
    sources: [{ sourceType: 'url', url: 'https://example.com/source' }],
    usage: usage(5_000, 2_000),
    startedAt: performance.now(),
    providerMetadata: {
      perplexity: { cost: { totalCost: 0.0042, currency: 'USD' } },
    },
  });

  assert.equal(result.tokenCost, 0.0042);
});

test('finalizeEngineResult rejects an empty response', () => {
  assert.throws(
    () =>
      finalizeEngineResult({
        engine: 'gemini',
        model: 'gemini-4-argon',
        text: '   ',
        sources: [],
        usage: usage(10, 0),
        startedAt: performance.now(),
      }),
    (error: unknown) => error instanceof EngineError && error.code === 'empty_response',
  );
});

test('runEnginePrompt fails fast with actionable missing-key and prompt errors', async () => {
  await assert.rejects(
    runEnginePrompt({ engine: 'chatgpt', queryText: 'best agency', apiKey: '  ' }),
    (error: unknown) =>
      error instanceof EngineError &&
      error.code === 'missing_api_key' &&
      error.message.includes('OPENAI_API_KEY'),
  );

  await assert.rejects(
    runEnginePrompt({ engine: 'gemini', queryText: '   ', apiKey: 'test-key' }),
    (error: unknown) => error instanceof EngineError && error.code === 'invalid_request',
  );
});

test('configuration helpers report BYOK readiness without exposing key values', () => {
  const empty = getEngineConfiguration({});
  assert.equal(empty.length, 4);
  assert.ok(empty.every((engine) => !engine.configured));
  assert.deepEqual(getConfiguredEngines({}), []);

  const env: NodeJS.ProcessEnv = {
    OPENAI_API_KEY: 'sk-test',
    GEMINI_API_KEY: 'gemini-test',
    ANTHROPIC_API_KEY: 'anthropic-test',
  };
  assert.deepEqual(getConfiguredEngines(env), ['chatgpt', 'gemini', 'claude']);
  const config = getEngineConfiguration(env);
  const gemini = config.find((engine) => engine.engine === 'gemini');
  assert.equal(gemini?.configured, true);
  assert.equal(gemini?.envVar, 'GOOGLE_GENERATIVE_AI_API_KEY');
  assert.equal(JSON.stringify(config).includes('gemini-test'), false);
});

test('model resolution trims overrides and falls back to defaults', () => {
  assert.equal(resolveEngineModel('claude', '  claude-custom  '), 'claude-custom');
  assert.equal(resolveEngineModel('claude', '   '), 'claude-sonnet-5-5');
  assert.equal(resolveEngineModel('perplexity'), 'low');
});
