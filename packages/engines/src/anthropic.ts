import { createAnthropic } from '@ai-sdk/anthropic';
import { generateText } from 'ai';
import { DEFAULT_ENGINE_MODELS, type EngineAdapter } from './types';
import { ENGINE_SYSTEM_PROMPT, finalizeEngineResult, resolveEngineModel } from './utils';

export const anthropicAdapter: EngineAdapter = {
  engine: 'claude',
  defaultModel: DEFAULT_ENGINE_MODELS.claude,

  async run(input) {
    const modelId = resolveEngineModel(input.engine, input.model);
    const anthropic = createAnthropic({ apiKey: input.apiKey });
    const startedAt = performance.now();

    const result = await generateText({
      model: anthropic(modelId),
      system: ENGINE_SYSTEM_PROMPT,
      prompt: input.queryText,
      tools: {
        web_search: anthropic.tools.webSearch_20260318({
          maxUses: 3,
        }),
      },
      abortSignal: input.abortSignal,
    });

    return finalizeEngineResult({
      engine: 'claude',
      model: modelId,
      text: result.text,
      sources: result.sources,
      usage: result.usage,
      startedAt,
      providerMetadata: result.providerMetadata,
    });
  },
};
