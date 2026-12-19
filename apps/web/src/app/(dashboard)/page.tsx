import { ArrowRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { BrandLeaderboard } from '@/components/overview/BrandLeaderboard';
import { CitationSourcesTable } from '@/components/overview/CitationSourcesTable';
import { EngineBreakdown } from '@/components/overview/EngineBreakdown';
import { KpiCard, type KpiCardProps } from '@/components/overview/KpiCard';
import { ShareOfVoiceChart, type ChartBrand } from '@/components/overview/ShareOfVoiceChart';
import { RunAllButton } from '@/components/runs/RunButtons';
import { PageHeader, SectionHeading, cardClass } from '@/components/ui/PageHeader';
import { SetupNotice, errorSummary } from '@/components/ui/SetupNotice';
import { brandColor } from '@/lib/engines';
import {
  formatNumber,
  formatPercent,
  formatShortDayUtc,
  formatSigned,
  formatSignedInt,
} from '@/lib/format';
import { addUtcDays, type KpiSet } from '@/lib/metrics';
import { getOverviewData } from '@/lib/queries';

export const metadata = { title: 'Overview' };

function toneFor(delta: number | null, higherIsBetter: boolean): 'good' | 'bad' | 'neutral' {
  if (delta === null || Math.abs(delta) < 0.05) return 'neutral';
  return delta > 0 === higherIsBetter ? 'good' : 'bad';
}

function buildKpiCards(data: NonNullable<Awaited<ReturnType<typeof getOverviewData>>>): KpiCardProps[] {
  const { kpis, daily, current } = data;
  const k: KpiSet = kpis;

  const ptsDelta = (delta: number | null) => (delta === null ? null : `${formatSigned(delta)} pts`);
  const countDelta = (delta: number | null) => (delta === null ? null : formatSignedInt(delta));
  const rankDelta = (delta: number | null) => (delta === null ? null : formatSigned(delta, 1));

  return [
    {
      label: 'Share of voice',
      value: formatPercent(k.shareOfVoice.value),
      deltaText: ptsDelta(k.shareOfVoice.delta),
      deltaTone: toneFor(k.shareOfVoice.delta, true),
      deltaNote: 'No prior period to compare',
      hint: 'Your mentions ÷ all tracked brand mentions in AI answers.',
      spark: daily.map((day) => day.shareOfVoice),
      tone: 'accent',
    },
    {
      label: 'Average rank',
      value: k.averageRank.value === null ? '—' : `#${k.averageRank.value.toFixed(1)}`,
      deltaText: rankDelta(k.averageRank.delta),
      deltaTone: toneFor(k.averageRank.delta, false),
      deltaNote: 'No prior period to compare',
      hint: 'Mean recommendation position when cited · lower is better.',
      spark: daily.map((day) => day.averageRank),
      tone: 'ink',
    },
    {
      label: 'Total citations',
      value: formatNumber(k.totalCitations.value),
      deltaText: countDelta(k.totalCitations.delta),
      deltaTone: toneFor(k.totalCitations.delta, true),
      deltaNote: 'No prior period to compare',
      hint: `${current.uniqueDomainCount} unique domains across ${formatNumber(current.runCount)} answers.`,
      spark: daily.map((day) => day.citations),
      tone: 'ink',
    },
    {
      label: 'Positive sentiment',
      value: formatPercent(k.positiveSentiment.value),
      deltaText: ptsDelta(k.positiveSentiment.delta),
      deltaTone: toneFor(k.positiveSentiment.delta, true),
      deltaNote: 'No prior period to compare',
      hint: 'Positive-toned mentions ÷ all mentions of your brand.',
      spark: daily.map((day) => day.positiveRate),
      tone: 'ink',
    },
  ];
}

export default async function OverviewPage() {
  let data: Awaited<ReturnType<typeof getOverviewData>>;
  try {
    data = await getOverviewData();
  } catch (error) {
    return <SetupNotice variant="error" detail={errorSummary(error)} />;
  }

  if (!data) return <SetupNotice variant="empty" />;

  const { kpis, windows, brand, brandNames } = data;
  const periodLabel = `${formatShortDayUtc(windows.kpiStart)} – ${formatShortDayUtc(
    addUtcDays(windows.kpiEnd, -1),
  )}`;

  const colors: Record<string, string> = {};
  brandNames.forEach((name, index) => {
    colors[name] = brandColor(index);
  });

  const chartBrands: ChartBrand[] = brandNames.map((name) => ({
    name,
    isPrimary: name === brand.name,
    color: colors[name] ?? '#64748b',
  }));

  const kpiCards = buildKpiCards(data);
  const hasPrompts = data.promptCount > 0;

  return (
    <div>
      <PageHeader
        eyebrow={`Overview · Last 7 days · ${periodLabel}`}
        title={
          <>
            What AI says about <span className="text-accent">{brand.name}</span>
          </>
        }
        description={
          hasPrompts
            ? `Share of voice, ranking and citations across ChatGPT, Perplexity, Gemini and Claude for ${data.promptCount} tracked ${data.promptCount === 1 ? 'prompt' : 'prompts'}. KPIs cover the last 7 days and compare against the 7 days before.`
            : 'Add your first tracked prompt to start measuring how AI assistants describe and cite your brand.'
        }
        actions={
          hasPrompts ? (
            <div className="flex flex-col items-start gap-2 md:items-end">
              <RunAllButton />
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-3">
                Last run {data.latestRunLabel}
              </span>
            </div>
          ) : (
            <Link
              href="/prompts"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-[13px] font-semibold text-cream transition hover:bg-night-3"
            >
              Add prompts <ArrowRight size={14} aria-hidden />
            </Link>
          )
        }
      />

      <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => (
          <KpiCard key={card.label} {...card} />
        ))}
      </section>

      {data.current.runCount === 0 ? (
        <section className={`mt-6 ${cardClass} p-6 sm:p-8`}>
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-deep">
              <Sparkles size={20} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-ink">
                No AI answers in the last 7 days
              </h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">
                {hasPrompts
                  ? 'Press “Run all prompts” to query each target engine with your BYOK keys and extract brand mentions. Or load the demo dataset with '
                  : 'Seed the demo workspace to explore with 14 days of sample answers, or create your own prompts.'}
                {hasPrompts ? (
                  <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[12px] text-ink">
                    pnpm db:seed
                  </code>
                ) : null}
                {hasPrompts ? '.' : ''}
              </p>
            </div>
            {!hasPrompts ? (
              <Link
                href="/prompts"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3.5 text-[12.5px] font-medium text-ink transition hover:border-ink-3"
              >
                Manage prompts <ArrowRight size={13} aria-hidden />
              </Link>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className={`${cardClass} p-5 sm:p-6 lg:col-span-8`}>
          <SectionHeading
            eyebrow="Share of voice over time"
            title="Who AI recommends, day by day"
            description="Tracked brand mentions per day across the last 14 days."
            actions={
              <span className="hidden rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.08em] text-ink-2 sm:inline-flex">
                14 days · daily
              </span>
            }
          />
          <div className="mt-5">
            <ShareOfVoiceChart data={data.sovSeries} brands={chartBrands} />
          </div>
        </section>

        <section className={`${cardClass} p-5 sm:p-6 lg:col-span-4`}>
          <SectionHeading
            eyebrow="Tracked set"
            title="Share of voice by brand"
            description="Last 7 days across you and your competitors."
          />
          <div className="mt-5">
            <BrandLeaderboard rows={data.leaderboard} colors={colors} />
          </div>
        </section>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className={`${cardClass} p-5 sm:p-6 lg:col-span-8`}>
          <SectionHeading
            eyebrow="Citation sources"
            title="Where AI engines point when they answer"
            description="Domains cited in answers to your tracked prompts during the last 7 days."
          />
          <div className="mt-5">
            <CitationSourcesTable
              sources={data.sources}
              totalCitations={kpis.totalCitations.value}
              uniqueDomains={data.current.uniqueDomainCount}
            />
          </div>
        </section>

        <section className={`${cardClass} p-5 sm:p-6 lg:col-span-4`}>
          <SectionHeading
            eyebrow="By engine"
            title="How each engine treats you"
            description="Mention rate and rank inside each assistant."
          />
          <div className="mt-5">
            <EngineBreakdown rows={data.engines} />
          </div>
        </section>
      </div>
    </div>
  );
}
