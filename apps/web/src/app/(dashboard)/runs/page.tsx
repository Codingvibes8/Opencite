import { RunsExplorer } from '@/components/runs/RunsExplorer';
import { SetupNotice, errorSummary } from '@/components/ui/SetupNotice';
import { getRunsPageData } from '@/lib/queries';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Runs & diff' };

export default async function RunsPage({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string | string[] }>;
}) {
  const params = await searchParams;
  const promptParam = typeof params.prompt === 'string' ? params.prompt : undefined;

  let data: Awaited<ReturnType<typeof getRunsPageData>>;
  try {
    data = await getRunsPageData(promptParam);
  } catch (error) {
    return <SetupNotice variant="error" detail={errorSummary(error)} />;
  }

  if (!data) return <SetupNotice variant="empty" />;

  return <RunsExplorer key={data.selectedPrompt?.id ?? 'none'} data={data} />;
}
