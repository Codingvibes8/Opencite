import { createOpenAI } from '@ai-sdk/openai';
import { generateText } from 'ai';
import { DEFAULT_ENGINE_MODELS, type EngineAdapter } from './types';
import { ENGINE_SYSTEM_PROMPT, finalizeEngineResult, resolveEngineModel } from './utils';

export const openaiAdapter: EngineAdapter = {
  engine: 'chatgpt',
  defaultModel: DEFAULT_ENGINE_MODELS.chatgpt,

  async run(input) {
    const modelId = resolveEngineModel(input.engine, input.model);
    const openai = createOpenAI({ apiKey: input.apiKey });
    const startedAt = performance.now();

    const result = await generateText({
      model: openai(modelId),
      system: ENGINE_SYSTEM_PROMPT,
      prompt: input.queryText,
      tools: {
        web_search: openai.tools.webSearch({
          searchContextSize: 'medium',
          externalWebAccess: true,
        }),
      },
      toolChoice: { type: 'tool', toolName: 'web_search' },
      abortSignal: input.abortSignal,
    });

    return finalizeEngineResult({
      engine: 'chatgpt',
      model: modelId,
      text: result.text,
      sources: result.sources,
      usage: result.usage,
      startedAt,
    });
  },
};
