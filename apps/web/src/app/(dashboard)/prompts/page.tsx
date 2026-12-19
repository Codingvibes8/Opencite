import { PromptsManager } from '@/components/prompts/PromptsManager';
import { SetupNotice, errorSummary } from '@/components/ui/SetupNotice';
import { getPromptsPageData } from '@/lib/queries';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Prompts' };

export default async function PromptsPage() {
  let data: Awaited<ReturnType<typeof getPromptsPageData>>;
  try {
    data = await getPromptsPageData();
  } catch (error) {
    return <SetupNotice variant="error" detail={errorSummary(error)} />;
  }

  if (!data) return <SetupNotice variant="empty" />;

  return <PromptsManager brandName={data.brandName} initialPrompts={data.prompts} />;
}
