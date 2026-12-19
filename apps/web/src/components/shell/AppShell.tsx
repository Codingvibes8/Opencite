'use client';

import { FileText, GitCompareArrows, LayoutDashboard, MessageSquareText, Radar } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Logo, LogoMark } from './Logo';

const NAV_ITEMS = [
  {
    href: '/',
    label: 'Overview',
    icon: LayoutDashboard,
    isActive: (pathname: string) => pathname === '/',
  },
  {
    href: '/prompts',
    label: 'Prompts',
    icon: MessageSquareText,
    isActive: (pathname: string) => pathname.startsWith('/prompts'),
  },
  {
    href: '/runs',
    label: 'Runs & diff',
    icon: GitCompareArrows,
    isActive: (pathname: string) => pathname.startsWith('/runs'),
  },
  {
    href: '/reports',
    label: 'Client reports',
    icon: FileText,
    isActive: (pathname: string) => pathname.startsWith('/reports'),
  },
] as const;

export interface AppShellProps {
  workspaceName: string;
  brandName: string | null;
  plan: string | null;
  children: ReactNode;
}

export function AppShell({ workspaceName, brandName, plan, children }: AppShellProps) {
  const pathname = usePathname() ?? '/';

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 flex-col overflow-hidden bg-night text-cream lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 -top-28 h-72 w-72 rounded-full bg-accent/25 blur-[90px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-white/10 to-transparent"
        />

        <div className="relative px-5 pb-6 pt-6">
          <Link href="/" className="inline-flex" aria-label="OpenCite home">
            <Logo dark />
          </Link>
        </div>

        <div className="relative mx-4 mb-7 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cream-2/80">
            Workspace
          </p>
          <p className="mt-1.5 truncate text-[13.5px] font-medium text-cream" title={workspaceName}>
            {workspaceName}
          </p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="truncate text-[11.5px] text-cream-2">
              {brandName ? `Tracking ${brandName}` : 'No brand seeded yet'}
            </span>
            {plan ? (
              <span className="shrink-0 rounded border border-accent/40 bg-accent/15 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#ffb89f]">
                {plan}
              </span>
            ) : null}
          </div>
        </div>

        <nav className="relative flex-1 px-3" aria-label="Primary">
          <p className="px-3 pb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-cream-2/70">
            Monitor
          </p>
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = item.isActive(pathname);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] transition-colors duration-150',
                      active
                        ? 'bg-cream font-semibold text-night shadow-[0_1px_0_rgba(255,255,255,0.35),0_6px_16px_rgba(0,0,0,0.25)]'
                        : 'text-cream/70 hover:bg-white/[0.06] hover:text-cream',
                    )}
                  >
                    <Icon
                      size={16}
                      strokeWidth={active ? 2.2 : 1.8}
                      className={cn('shrink-0', active ? 'text-accent' : 'text-cream-2 group-hover:text-cream')}
                    />
                    <span>{item.label}</span>
                    {active ? (
                      <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="relative mt-auto space-y-4 px-4 pb-5 pt-6">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
            <div className="flex items-center gap-2 text-[12px] font-medium text-cream">
              <Radar size={14} className="text-accent" aria-hidden />
              Bring your own keys
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-cream-2">
              Prompts run on your worker with your OpenAI, Perplexity, Google and Anthropic keys. No
              per-seat fees.
            </p>
          </div>
          <p className="px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-cream-2/60">
            OpenCite OSS · MIT · v0.1.0
          </p>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-night/95 text-cream backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 pb-2.5 pt-3">
            <Link href="/" className="inline-flex" aria-label="OpenCite home">
              <Logo dark />
            </Link>
            <span className="max-w-[46%] truncate rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] text-cream-2">
              {brandName ?? workspaceName}
            </span>
          </div>
          <nav aria-label="Primary" className="thin-scrollbar overflow-x-auto px-3 pb-2.5">
            <ul className="flex min-w-max items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const active = item.isActive(pathname);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'block rounded-lg px-3 py-1.5 text-[12.5px] transition-colors',
                        active
                          ? 'bg-cream font-semibold text-night'
                          : 'text-cream/70 hover:bg-white/[0.06] hover:text-cream',
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </header>

        <main className="relative flex-1">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(900px_360px_at_88%_-12%,rgba(226,81,42,0.09),transparent_65%)]"
          />
          <div className="relative mx-auto w-full max-w-[1280px] px-5 pb-20 pt-7 sm:px-8 lg:px-10 lg:pt-10">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export function MobileLogoMark() {
  return <LogoMark className="h-7 w-7" />;
}
