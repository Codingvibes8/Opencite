import { createGoogle } from '@ai-sdk/google';
import { generateText } from 'ai';
import { DEFAULT_ENGINE_MODELS, type EngineAdapter } from './types';
import { ENGINE_SYSTEM_PROMPT, finalizeEngineResult, resolveEngineModel } from './utils';

export const geminiAdapter: EngineAdapter = {
  engine: 'gemini',
  defaultModel: DEFAULT_ENGINE_MODELS.gemini,

  async run(input) {
    const modelId = resolveEngineModel(input.engine, input.model);
    const google = createGoogle({ apiKey: input.apiKey });
    const startedAt = performance.now();

    const result = await generateText({
      model: google(modelId),
      system: ENGINE_SYSTEM_PROMPT,
      prompt: input.queryText,
      tools: {
        google_search: google.tools.googleSearch({}),
      },
      abortSignal: input.abortSignal,
    });

    return finalizeEngineResult({
      engine: 'gemini',
      model: modelId,
      text: result.text,
      sources: result.sources,
      usage: result.usage,
      startedAt,
      providerMetadata: result.providerMetadata,
    });
  },
};
