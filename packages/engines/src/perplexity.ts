import { createPerplexity } from '@ai-sdk/perplexity';
import { generateText } from 'ai';
import { DEFAULT_ENGINE_MODELS, type EngineAdapter } from './types';
import { ENGINE_SYSTEM_PROMPT, finalizeEngineResult, resolveEngineModel } from './utils';

export const perplexityAdapter: EngineAdapter = {
  engine: 'perplexity',
  defaultModel: DEFAULT_ENGINE_MODELS.perplexity,

  async run(input) {
    const modelId = resolveEngineModel(input.engine, input.model);
    const perplexity = createPerplexity({ apiKey: input.apiKey });
    const startedAt = performance.now();

    const result = await generateText({
      model: perplexity(modelId),
      system: ENGINE_SYSTEM_PROMPT,
      prompt: input.queryText,
      abortSignal: input.abortSignal,
    });

    return finalizeEngineResult({
      engine: 'perplexity',
      model: modelId,
      text: result.text,
      sources: result.sources,
      usage: result.usage,
      startedAt,
      providerMetadata: result.providerMetadata,
    });
  },
};
