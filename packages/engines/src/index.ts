import { anthropicAdapter } from './anthropic';
import { geminiAdapter } from './gemini';
import { openaiAdapter } from './openai';
import { perplexityAdapter } from './perplexity';
import {
  ENGINE_API_KEY_ENV,
  ENGINE_IDS,
  ENGINE_LABELS,
  EngineError,
  type EngineAdapter,
  type EngineId,
  type EngineRunResult,
  type RunEnginePromptInput,
} from './types';
import {
  extractSourceUrls,
  extractUrlsFromText,
  getEngineApiKeyFromEnv,
  normalizeCitations,
  requireEngineApiKey,
  wrapProviderError,
} from './utils';

export * from './types';
export * from './pricing';
export {
  cleanUrlCandidate,
  extractSourceUrls,
  extractUrlsFromText,
  getEngineApiKeyFromEnv,
  normalizeCitations,
} from './utils';

const ADAPTERS: Readonly<Record<EngineId, EngineAdapter>> = {
  chatgpt: openaiAdapter,
  perplexity: perplexityAdapter,
  gemini: geminiAdapter,
  claude: anthropicAdapter,
};

export function getEngineAdapter(engine: EngineId): EngineAdapter {
  const adapter = ADAPTERS[engine];
  if (!adapter) {
    throw new EngineError(`Unsupported engine: ${String(engine)}`, 'invalid_request', engine);
  }
  return adapter;
}

/**
 * Unified entry point for asking an AI engine a tracked prompt.
 * Handles BYOK validation, adapter dispatch, citations, latency, usage and cost.
 */
export async function runEnginePrompt(input: RunEnginePromptInput): Promise<EngineRunResult> {
  const engine = input.engine;
  const adapter = getEngineAdapter(engine);
  const queryText = input.queryText.trim();

  if (!queryText) {
    throw new EngineError('A non-empty prompt is required.', 'invalid_request', engine);
  }

  const apiKey = requireEngineApiKey(engine, input.apiKey);

  try {
    return await adapter.run({
      ...input,
      queryText,
      apiKey,
    });
  } catch (error) {
    throw wrapProviderError(engine, error);
  }
}

/** List configured engines without making network calls. */
export function getConfiguredEngines(env: NodeJS.ProcessEnv = process.env): EngineId[] {
  return ENGINE_IDS.filter((engine) => Boolean(getEngineApiKeyFromEnv(engine, env)));
}

/** Human-readable setup status for dashboard warnings and worker preflight checks. */
export function getEngineConfiguration(env: NodeJS.ProcessEnv = process.env): Array<{
  engine: EngineId;
  label: string;
  envVar: string;
  configured: boolean;
  defaultModel: string;
}> {
  return ENGINE_IDS.map((engine) => ({
    engine,
    label: ENGINE_LABELS[engine],
    envVar: ENGINE_API_KEY_ENV[engine],
    configured: Boolean(getEngineApiKeyFromEnv(engine, env)),
    defaultModel: ADAPTERS[engine].defaultModel,
  }));
}

export function engineSourcesToCitations(
  sources: Parameters<typeof extractSourceUrls>[0],
  text = '',
): string[] {
  return normalizeCitations([...extractSourceUrls(sources), ...extractUrlsFromText(text)]);
}
