import { z } from 'zod';
import { ENGINE_IDS, INTENT_IDS, SCHEDULE_IDS } from './engines';

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const queryText = z
  .string({ error: 'Prompt text is required.' })
  .trim()
  .min(8, 'Prompt must be at least 8 characters.')
  .max(400, 'Prompt must be 400 characters or fewer.');

const engines = z
  .array(z.enum(ENGINE_IDS, { error: 'Unknown target engine.' }), {
    error: 'Pick at least one target engine.',
  })
  .min(1, 'Pick at least one target engine.')
  .transform((list) => [...new Set(list)]);

export const promptCreateSchema = z.object({
  queryText,
  intent: z.enum(INTENT_IDS, { error: 'Intent must be transactional, comparison or informational.' }),
  engines,
  schedule: z.enum(SCHEDULE_IDS, { error: 'Schedule must be daily or weekly.' }).default('weekly'),
});

export const promptUpdateSchema = z
  .object({
    queryText: queryText.optional(),
    intent: z
      .enum(INTENT_IDS, { error: 'Intent must be transactional, comparison or informational.' })
      .optional(),
    engines: engines.optional(),
    schedule: z.enum(SCHEDULE_IDS, { error: 'Schedule must be daily or weekly.' }).optional(),
  })
  .refine(
    (value) =>
      value.queryText !== undefined ||
      value.intent !== undefined ||
      value.engines !== undefined ||
      value.schedule !== undefined,
    { message: 'Provide at least one field to update.' },
  );

export const triggerRequestSchema = z
  .object({
    promptIds: z
      .array(z.string().regex(UUID_PATTERN, 'promptIds must contain valid prompt ids.'))
      .max(200, 'Too many prompts in a single request.')
      .optional(),
  })
  .optional();

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request body.';
}

/** Read a JSON body, returning `undefined` for empty bodies and `null` for malformed JSON. */
export async function readJson(request: Request): Promise<unknown | null> {
  const raw = await request.text();
  if (!raw.trim()) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
