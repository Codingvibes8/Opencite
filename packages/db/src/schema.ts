import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const ENGINE_IDS = ['chatgpt', 'perplexity', 'gemini', 'claude'] as const;
export type EngineId = (typeof ENGINE_IDS)[number];

export const PROMPT_INTENTS = ['transactional', 'informational', 'comparison'] as const;
export type PromptIntent = (typeof PROMPT_INTENTS)[number];

export const PROMPT_SCHEDULES = ['daily', 'weekly'] as const;
export type PromptSchedule = (typeof PROMPT_SCHEDULES)[number];

export const SENTIMENTS = ['positive', 'neutral', 'negative'] as const;
export type Sentiment = (typeof SENTIMENTS)[number];

export const workspacePlanEnum = pgEnum('workspace_plan', ['free', 'pro', 'agency']);
export const engineEnum = pgEnum('engine', ENGINE_IDS);
export const promptIntentEnum = pgEnum('prompt_intent', PROMPT_INTENTS);
export const promptScheduleEnum = pgEnum('prompt_schedule', PROMPT_SCHEDULES);
export const sentimentEnum = pgEnum('sentiment', SENTIMENTS);

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
};

export const workspaces = pgTable('workspaces', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  plan: workspacePlanEnum('plan').notNull().default('free'),
  apiKeysEncrypted: text('api_keys_encrypted'),
  ...timestamps,
});

export const brands = pgTable(
  'brands',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    domain: text('domain').notNull(),
    aliases: jsonb('aliases')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    competitors: jsonb('competitors')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    ...timestamps,
  },
  (table) => [index('brands_workspace_id_idx').on(table.workspaceId)],
);

export const prompts = pgTable(
  'prompts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'cascade' }),
    queryText: text('query_text').notNull(),
    intent: promptIntentEnum('intent').notNull().default('informational'),
    engines: jsonb('engines').$type<EngineId[]>().notNull(),
    schedule: promptScheduleEnum('schedule').notNull().default('weekly'),
    ...timestamps,
  },
  (table) => [index('prompts_brand_id_idx').on(table.brandId)],
);

export const runs = pgTable(
  'runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    promptId: uuid('prompt_id')
      .notNull()
      .references(() => prompts.id, { onDelete: 'cascade' }),
    engine: engineEnum('engine').notNull(),
    rawResponse: text('raw_response').notNull(),
    citations: jsonb('citations')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    latencyMs: integer('latency_ms').notNull(),
    tokenCost: real('token_cost').notNull().default(0),
    executedAt: timestamp('executed_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('runs_prompt_id_idx').on(table.promptId),
    index('runs_executed_at_idx').on(table.executedAt),
  ],
);

export const mentions = pgTable(
  'mentions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => runs.id, { onDelete: 'cascade' }),
    brandName: text('brand_name').notNull(),
    isPrimaryBrand: boolean('is_primary_brand').notNull().default(false),
    position: integer('position'),
    sentiment: sentimentEnum('sentiment').notNull().default('neutral'),
    snippet: text('snippet').notNull(),
  },
  (table) => [index('mentions_run_id_idx').on(table.runId)],
);

export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    dateRange: text('date_range').notNull(),
    summaryMarkdown: text('summary_markdown').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('reports_brand_id_idx').on(table.brandId)],
);

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
export type Brand = typeof brands.$inferSelect;
export type NewBrand = typeof brands.$inferInsert;
export type Prompt = typeof prompts.$inferSelect;
export type NewPrompt = typeof prompts.$inferInsert;
export type Run = typeof runs.$inferSelect;
export type NewRun = typeof runs.$inferInsert;
export type Mention = typeof mentions.$inferSelect;
export type NewMention = typeof mentions.$inferInsert;
export type Report = typeof reports.$inferSelect;
export type NewReport = typeof reports.$inferInsert;
