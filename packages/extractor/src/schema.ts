import { z } from 'zod';

export const SENTIMENT_VALUES = ['positive', 'neutral', 'negative'] as const;
export const sentimentSchema = z.enum(SENTIMENT_VALUES);
export type Sentiment = z.infer<typeof sentimentSchema>;

export const competitorMentionSchema = z
  .object({
    name: z.string().min(1).max(160).describe('The competitor name as written in the answer.'),
    position: z
      .number()
      .int()
      .min(1)
      .max(25)
      .nullable()
      .describe('1-based recommendation rank, or null when no order is implied.'),
    sentiment: sentimentSchema.describe('Tone of the answer toward this competitor.'),
    snippet: z
      .string()
      .min(1)
      .max(600)
      .describe('A short supporting excerpt or faithful summary from the answer.'),
  })
  .strict();

export const extractionSchema = z
  .object({
    primaryBrandMentioned: z
      .boolean()
      .describe('True only when the primary brand (or one of its aliases) appears in the answer.'),
    rankPosition: z
      .number()
      .int()
      .min(1)
      .max(25)
      .nullable()
      .describe(
        'The 1-based rank of the primary brand among recommended companies, or null when absent or unranked.',
      ),
    sentiment: sentimentSchema.describe(
      'Sentiment toward the primary brand. Use neutral when the brand is absent.',
    ),
    citedUrls: z
      .array(z.string().url())
      .max(50)
      .describe('Every absolute URL explicitly cited or listed in the answer. No invented URLs.'),
    competitorsMentioned: z
      .array(competitorMentionSchema)
      .max(12)
      .describe('Only configured competitors that are explicitly named in the answer.'),
  })
  .strict();

export type CompetitorMention = z.infer<typeof competitorMentionSchema>;
export type ExtractionOutput = z.infer<typeof extractionSchema>;
