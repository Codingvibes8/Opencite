import type { EngineId } from './types';

export interface ModelPricing {
  /** USD per one million input tokens. */
  inputPerMillionUsd: number;
  /** USD per one million output tokens. */
  outputPerMillionUsd: number;
}

/**
 * Public list prices for the default models, in USD per million tokens.
 * Override them with createEngineRunner({ pricing }) if your contract differs.
 * Perplexity calls prefer the actual cost returned in provider metadata and
 * only use this table as a fallback.
 */
export const DEFAULT_MODEL_PRICING: Readonly<Record<string, ModelPricing>> = {
  'gpt-6.1-sol': { inputPerMillionUsd: 2, outputPerMillionUsd: 10 },
  low: { inputPerMillionUsd: 3, outputPerMillionUsd: 15 },
  'gemini-4-argon': { inputPerMillionUsd: 4, outputPerMillionUsd: 20 },
  'claude-sonnet-5-5': { inputPerMillionUsd: 2, outputPerMillionUsd: 10 },
};

import { DEFAULT_ENGINE_MODELS } from './types';

export type PricingTable = Readonly<Record<string, ModelPricing>>;

export function estimateTokenCost(
  model: string,
  usage: { inputTokens: number; outputTokens: number },
  pricing: PricingTable = DEFAULT_MODEL_PRICING,
): number {
  const modelPricing = pricing[model];
  if (!modelPricing) return 0;

  const cost =
    (usage.inputTokens * modelPricing.inputPerMillionUsd +
      usage.outputTokens * modelPricing.outputPerMillionUsd) /
    1_000_000;

  return Number(cost.toFixed(6));
}

export function defaultModelsByEngine(): Record<EngineId, string> {
  return { ...DEFAULT_ENGINE_MODELS };
}
