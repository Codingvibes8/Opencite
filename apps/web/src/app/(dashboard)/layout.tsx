import type { ReactNode } from 'react';
import { RunTriggerProvider } from '@/components/runs/RunTriggerProvider';
import { AppShell } from '@/components/shell/AppShell';
import { getShellData } from '@/lib/queries';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const shell = await getShellData();

  return (
    <RunTriggerProvider>
      <AppShell
        workspaceName={shell?.workspaceName ?? 'OpenCite workspace'}
        brandName={shell?.brandName ?? null}
        plan={shell?.plan ?? null}
      >
        {children}
      </AppShell>
    </RunTriggerProvider>
  );
}
