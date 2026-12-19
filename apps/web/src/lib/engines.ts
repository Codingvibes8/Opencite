export const ENGINE_IDS = ['chatgpt', 'perplexity', 'gemini', 'claude'] as const;
export type EngineId = (typeof ENGINE_IDS)[number];

export interface EngineMeta {
  id: EngineId;
  label: string;
  /** Compact code used inside badges. */
  short: string;
  /** Brand-ish accent used for dots and chart series. */
  color: string;
  /** Tinted background for badges. */
  soft: string;
  /** BYOK environment variable the worker reads for this engine. */
  envVar: string;
}

export const ENGINE_META: Record<EngineId, EngineMeta> = {
  chatgpt: {
    id: 'chatgpt',
    label: 'ChatGPT',
    short: 'GPT',
    color: '#0f7b62',
    soft: '#dcf1e9',
    envVar: 'OPENAI_API_KEY',
  },
  perplexity: {
    id: 'perplexity',
    label: 'Perplexity',
    short: 'PPX',
    color: '#0b6e82',
    soft: '#d9eff4',
    envVar: 'PERPLEXITY_API_KEY',
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    short: 'GEM',
    color: '#3157c4',
    soft: '#e1e8fb',
    envVar: 'GOOGLE_GENERATIVE_AI_API_KEY',
  },
  claude: {
    id: 'claude',
    label: 'Claude',
    short: 'CLD',
    color: '#b0532b',
    soft: '#f6e2d6',
    envVar: 'ANTHROPIC_API_KEY',
  },
};

export function isEngineId(value: unknown): value is EngineId {
  return typeof value === 'string' && (ENGINE_IDS as readonly string[]).includes(value);
}

export const INTENT_IDS = ['transactional', 'comparison', 'informational'] as const;
export type PromptIntent = (typeof INTENT_IDS)[number];

export const INTENT_META: Record<
  PromptIntent,
  { label: string; description: string; chipClass: string; dotClass: string }
> = {
  transactional: {
    label: 'Transactional',
    description: 'High-intent buyer ready to choose',
    chipClass: 'bg-accent-soft text-accent-deep border-accent/20',
    dotClass: 'bg-accent',
  },
  comparison: {
    label: 'Comparison',
    description: 'Head-to-head or “best of” evaluation',
    chipClass: 'bg-blue-soft text-blue-deep border-blue/20',
    dotClass: 'bg-blue',
  },
  informational: {
    label: 'Informational',
    description: 'Research, pricing and how-to questions',
    chipClass: 'bg-paper-2 text-ink-2 border-line-strong',
    dotClass: 'bg-ink-3',
  },
};

export function isPromptIntent(value: unknown): value is PromptIntent {
  return typeof value === 'string' && (INTENT_IDS as readonly string[]).includes(value);
}

export const SCHEDULE_IDS = ['daily', 'weekly'] as const;
export type PromptSchedule = (typeof SCHEDULE_IDS)[number];

export const SCHEDULE_META: Record<PromptSchedule, { label: string; hint: string }> = {
  daily: { label: 'Daily', hint: 'Re-run every day at the scheduled sweep' },
  weekly: { label: 'Weekly', hint: 'Re-run once every 7 days' },
};

export const SENTIMENT_IDS = ['positive', 'neutral', 'negative'] as const;
export type Sentiment = (typeof SENTIMENT_IDS)[number];

export const SENTIMENT_META: Record<Sentiment, { label: string; chipClass: string; dotClass: string }> = {
  positive: {
    label: 'Positive',
    chipClass: 'bg-positive-soft text-positive-deep border-positive/20',
    dotClass: 'bg-positive',
  },
  neutral: {
    label: 'Neutral',
    chipClass: 'bg-paper-2 text-ink-2 border-line-strong',
    dotClass: 'bg-ink-3',
  },
  negative: {
    label: 'Negative',
    chipClass: 'bg-negative-soft text-negative-deep border-negative/20',
    dotClass: 'bg-negative',
  },
};

/** Chart colors: index 0 belongs to the tracked brand, the rest to competitors. */
export const BRAND_PALETTE = ['#e2512a', '#3157c4', '#0f8a7b', '#c08a2e', '#8b5cf6', '#64748b'] as const;

export function brandColor(index: number): string {
  return BRAND_PALETTE[index % BRAND_PALETTE.length] ?? '#64748b';
}
