import { asc, eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { prompts } from '@opencite/db';
import { getDb } from '@/lib/db';
import { getActiveBrand } from '@/lib/queries';
import { firstIssue, promptCreateSchema, readJson } from '@/lib/validation';

export const dynamic = 'force-dynamic';

function errorResponse(status: number, error: string, code?: string) {
  return NextResponse.json({ error, ...(code ? { code } : {}) }, { status });
}

export async function GET() {
  try {
    const active = await getActiveBrand();
    if (!active) return NextResponse.json({ prompts: [] });

    const rows = await getDb()
      .select()
      .from(prompts)
      .where(eq(prompts.brandId, active.brandId))
      .orderBy(asc(prompts.createdAt));
    return NextResponse.json({ prompts: rows });
  } catch (error) {
    return errorResponse(
      500,
      error instanceof Error ? error.message : 'Could not load prompts.',
      'database_error',
    );
  }
}

export async function POST(request: Request) {
  const raw = await readJson(request);
  if (raw === null || raw === undefined || typeof raw !== 'object' || Array.isArray(raw)) {
    return errorResponse(400, 'Request body must be a JSON object.');
  }

  const parsed = promptCreateSchema.safeParse(raw);
  if (!parsed.success) return errorResponse(400, firstIssue(parsed.error));

  try {
    const active = await getActiveBrand();
    if (!active) {
      return errorResponse(
        409,
        'No brand exists yet. Seed the workspace with "pnpm db:seed" or create a brand before adding prompts.',
        'brand_missing',
      );
    }

    const [created] = await getDb()
      .insert(prompts)
      .values({
        brandId: active.brandId,
        queryText: parsed.data.queryText,
        intent: parsed.data.intent,
        engines: parsed.data.engines,
        schedule: parsed.data.schedule,
      })
      .returning();

    if (!created) return errorResponse(500, 'The prompt could not be saved.');
    return NextResponse.json({ prompt: created }, { status: 201 });
  } catch (error) {
    return errorResponse(
      500,
      error instanceof Error ? error.message : 'The prompt could not be saved.',
      'database_error',
    );
  }
}
