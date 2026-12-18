import type { LanguageModelUsage } from 'ai';
import { estimateTokenCost, type PricingTable } from './pricing';
import {
  DEFAULT_ENGINE_MODELS,
  ENGINE_API_KEY_ENV,
  ENGINE_LABELS,
  EngineError,
  type EngineId,
  type EngineRunResult,
  type EngineTokenUsage,
} from './types';

export const ENGINE_SYSTEM_PROMPT =
  'You are a helpful assistant answering a user question. When web search is available, use it to verify current facts and cite the sources you rely on. For recommendation questions, give a concise, prioritized shortlist of named options with a short reason for each. Do not invent sources or facts.';

const URL_PATTERN = /https?:\/\/[^\s<>"'`)\]}]+/gi;
const TRAILING_URL_PUNCTUATION = /[.,;:!?]+$/;

export function resolveEngineModel(engine: EngineId, override?: string): string {
  const model = override?.trim();
  return model && model.length > 0 ? model : DEFAULT_ENGINE_MODELS[engine];
}

export function getEngineApiKeyFromEnv(
  engine: EngineId,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const primary = env[ENGINE_API_KEY_ENV[engine]]?.trim();
  if (primary) return primary;

  if (engine === 'gemini') {
    const fallback = env.GEMINI_API_KEY?.trim();
    if (fallback) return fallback;
  }

  return undefined;
}

export function requireEngineApiKey(engine: EngineId, apiKey: string | undefined): string {
  const trimmed = apiKey?.trim();
  if (!trimmed) {
    throw new EngineError(
      `${ENGINE_LABELS[engine]} API key is missing. Set ${ENGINE_API_KEY_ENV[engine]} before running this engine.`,
      'missing_api_key',
      engine,
    );
  }
  return trimmed;
}

export function cleanUrlCandidate(candidate: string): string | null {
  const trimmed = candidate
    .trim()
    .replace(/^<+/, '')
    .replace(/[>.,;:!?]+$/, '');
  if (!/^https?:\/\//i.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeCitations(candidates: Iterable<string>): string[] {
  const seen = new Set<string>();
  const citations: string[] = [];

  for (const candidate of candidates) {
    const cleaned = cleanUrlCandidate(candidate);
    if (!cleaned) continue;
    const dedupeKey = cleaned.replace(/\/$/, '').toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    citations.push(cleaned);
  }

  return citations;
}

export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(URL_PATTERN) ?? [];
  return normalizeCitations(matches.map((match) => match.replace(TRAILING_URL_PUNCTUATION, '')));
}

/** Structural subset of AI SDK source objects; avoids depending on provider internals. */
export interface EngineSource {
  sourceType: string;
  url?: string;
}

export function extractSourceUrls(sources: readonly EngineSource[]): string[] {
  const urls: string[] = [];
  for (const source of sources) {
    if (source.sourceType === 'url' && typeof source.url === 'string') urls.push(source.url);
  }
  return urls;
}

function normalizeUsage(usage: LanguageModelUsage): EngineTokenUsage {
  const inputTokens = usage.inputTokens ?? 0;
  const outputTokens = usage.outputTokens ?? 0;
  return {
    inputTokens,
    outputTokens,
    totalTokens: usage.totalTokens ?? inputTokens + outputTokens,
  };
}

function readPerplexityCost(providerMetadata: unknown): number | null {
  if (typeof providerMetadata !== 'object' || providerMetadata === null) return null;
  const perplexity = (providerMetadata as Record<string, unknown>).perplexity;
  if (typeof perplexity !== 'object' || perplexity === null) return null;
  const cost = (perplexity as Record<string, unknown>).cost;
  if (typeof cost !== 'object' || cost === null) return null;
  const record = cost as Record<string, unknown>;
  if (typeof record.totalCost !== 'number' || !Number.isFinite(record.totalCost)) return null;
  if (record.currency !== undefined && record.currency !== 'USD') return null;
  return record.totalCost;
}

export interface FinalizeEngineResultInput {
  engine: EngineId;
  model: string;
  text: string;
  sources: readonly EngineSource[];
  usage: LanguageModelUsage;
  startedAt: number;
  providerMetadata?: unknown;
  pricing?: PricingTable;
}

export function finalizeEngineResult(input: FinalizeEngineResultInput): EngineRunResult {
  const rawResponse = input.text.trim();
  if (!rawResponse) {
    throw new EngineError(
      `${ENGINE_LABELS[input.engine]} returned an empty response. Try again or choose another model.`,
      'empty_response',
      input.engine,
    );
  }

  const usage = normalizeUsage(input.usage);
  const providerCost =
    input.engine === 'perplexity' ? readPerplexityCost(input.providerMetadata) : null;
  const tokenCost =
    providerCost !== null
      ? Number(providerCost.toFixed(6))
      : estimateTokenCost(input.model, usage, input.pricing);

  const citations = normalizeCitations([
    ...extractSourceUrls(input.sources),
    ...extractUrlsFromText(rawResponse),
  ]);

  return {
    engine: input.engine,
    model: input.model,
    rawResponse,
    citations,
    latencyMs: Math.max(0, Math.round(performance.now() - input.startedAt)),
    tokenCost,
    usage,
  };
}

export function wrapProviderError(engine: EngineId, error: unknown): EngineError {
  if (error instanceof EngineError) return error;
  const detail = error instanceof Error ? error.message : 'Unknown provider error';
  return new EngineError(
    `${ENGINE_LABELS[engine]} request failed: ${detail}`,
    'provider_error',
    engine,
    { cause: error },
  );
}
