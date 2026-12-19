import { buildReportCsvFromRuns } from '@/lib/csv';
import { getReportData } from '@/lib/queries';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

/** Download the raw engine-level answers behind a public report as a CSV. */
export async function GET(_request: Request, context: RouteContext) {
  const { slug } = await context.params;

  let data: Awaited<ReturnType<typeof getReportData>>;
  try {
    data = await getReportData(slug);
  } catch (error) {
    console.error('Report CSV export failed:', error);
    return new Response('The report export is temporarily unavailable.\n', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (!data) {
    return new Response('Report not found.\n', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  const csv = buildReportCsvFromRuns(data.runs);
  const safeSlug = data.report.slug.replace(/[^a-z0-9-_]+/gi, '-');
  const filename = `${safeSlug || 'report'}.csv`;

  // A UTF-8 BOM keeps Excel happy with non-ASCII brand names and em dashes.
  return new Response(`\uFEFF${csv}`, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
