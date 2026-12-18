export const ENGINE_IDS = ['chatgpt', 'perplexity', 'gemini', 'claude'] as const;

export type EngineId = (typeof ENGINE_IDS)[number];

export const ENGINE_LABELS: Record<EngineId, string> = {
  chatgpt: 'ChatGPT',
  perplexity: 'Perplexity',
  gemini: 'Gemini',
  claude: 'Claude',
};

export const ENGINE_API_KEY_ENV: Record<EngineId, string> = {
  chatgpt: 'OPENAI_API_KEY',
  perplexity: 'PERPLEXITY_API_KEY',
  gemini: 'GOOGLE_GENERATIVE_AI_API_KEY',
  claude: 'ANTHROPIC_API_KEY',
};

export const DEFAULT_ENGINE_MODELS: Record<EngineId, string> = {
  chatgpt: 'gpt-6.1-sol',
  perplexity: 'low',
  gemini: 'gemini-4-argon',
  claude: 'claude-sonnet-5-5',
};

export interface EngineTokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface RunEnginePromptInput {
  engine: EngineId;
  queryText: string;
  apiKey: string;
  /** Override the default model or Perplexity Agent API preset. */
  model?: string;
  abortSignal?: AbortSignal;
}

export interface EngineRunResult {
  engine: EngineId;
  model: string;
  rawResponse: string;
  citations: string[];
  latencyMs: number;
  /** Estimated USD cost for this call based on reported token usage. */
  tokenCost: number;
  usage: EngineTokenUsage;
}

export interface EngineAdapterRunInput extends RunEnginePromptInput {
  apiKey: string;
  queryText: string;
}

export interface EngineAdapter {
  readonly engine: EngineId;
  readonly defaultModel: string;
  run(input: EngineAdapterRunInput): Promise<EngineRunResult>;
}

export type EngineErrorCode =
  'missing_api_key' | 'invalid_request' | 'empty_response' | 'provider_error';

export class EngineError extends Error {
  readonly code: EngineErrorCode;
  readonly engine: EngineId;

  constructor(message: string, code: EngineErrorCode, engine: EngineId, options?: ErrorOptions) {
    super(message, options);
    this.name = 'EngineError';
    this.code = code;
    this.engine = engine;
  }
}

export function isEngineError(error: unknown): error is EngineError {
  return error instanceof EngineError;
}
