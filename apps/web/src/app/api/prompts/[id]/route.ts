import { and, eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { prompts } from '@opencite/db';
import { getDb } from '@/lib/db';
import { getActiveBrand } from '@/lib/queries';
import { UUID_PATTERN, firstIssue, promptUpdateSchema, readJson } from '@/lib/validation';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function errorResponse(status: number, error: string, code?: string) {
  return NextResponse.json({ error, ...(code ? { code } : {}) }, { status });
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return errorResponse(400, 'Invalid prompt id.');

  const raw = await readJson(request);
  if (raw === null || raw === undefined || typeof raw !== 'object' || Array.isArray(raw)) {
    return errorResponse(400, 'Request body must be a JSON object.');
  }

  const parsed = promptUpdateSchema.safeParse(raw);
  if (!parsed.success) return errorResponse(400, firstIssue(parsed.error));

  try {
    const active = await getActiveBrand();
    if (!active) return errorResponse(404, 'Prompt not found.', 'prompt_not_found');

    const [updated] = await getDb()
      .update(prompts)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(prompts.id, id), eq(prompts.brandId, active.brandId)))
      .returning();

    if (!updated) return errorResponse(404, 'Prompt not found.', 'prompt_not_found');
    return NextResponse.json({ prompt: updated });
  } catch (error) {
    return errorResponse(
      500,
      error instanceof Error ? error.message : 'The prompt could not be updated.',
      'database_error',
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return errorResponse(400, 'Invalid prompt id.');

  try {
    const active = await getActiveBrand();
    if (!active) return errorResponse(404, 'Prompt not found.', 'prompt_not_found');

    const deleted = await getDb()
      .delete(prompts)
      .where(and(eq(prompts.id, id), eq(prompts.brandId, active.brandId)))
      .returning({ id: prompts.id });

    if (deleted.length === 0) return errorResponse(404, 'Prompt not found.', 'prompt_not_found');
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    return errorResponse(
      500,
      error instanceof Error ? error.message : 'The prompt could not be deleted.',
      'database_error',
    );
  }
}
