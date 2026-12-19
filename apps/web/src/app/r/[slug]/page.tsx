import { Download, FileText, Quote } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ReportTrendChart, type TrendPoint } from '@/components/report/ReportTrendChart';
import { Logo, LogoMark } from '@/components/shell/Logo';
import { brandColor } from '@/lib/engines';
import {
  formatDateUtc,
  formatNumber,
  formatPercent,
  formatRank,
} from '@/lib/format';
import { SOURCE_CATEGORY_META } from '@/lib/metrics';
import { getReportBranding, type ReportBranding } from '@/lib/report-config';
import { getReportData, splitMarkdownTitle } from '@/lib/queries';

export const dynamic = 'force-dynamic';

interface ReportPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ReportPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const data = await getReportData(slug);
    if (!data) return { title: 'Report not found' };
    const { title } = splitMarkdownTitle(data.report.summaryMarkdown);
    const reportTitle = title ?? `${data.brand.name} — AI Visibility Brief`;
    return {
      title: reportTitle,
      description: `${data.report.dateRange} · How ChatGPT, Perplexity, Gemini and Claude describe and cite ${data.brand.name}.`,
      robots: { index: false, follow: false },
    };
  } catch {
    return { title: 'AI Visibility Brief' };
  }
}

function ReportHeader({
  branding,
  brandName,
  brandDomain,
  dateRange,
}: {
  branding: ReportBranding;
  brandName: string;
  brandDomain: string;
  dateRange: string;
}) {
  const agencyName = branding.agencyName;
  const logoUrl = branding.agencyLogoUrl;
  const website = branding.agencyWebsite;

  const agencyMark = (() => {
    if (!agencyName && !logoUrl) return <Logo />;
    const inner = (
      <span className="inline-flex items-center gap-2.5">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt={agencyName ?? 'Agency logo'}
            className="h-8 w-8 rounded-lg border border-line bg-white object-cover"
          />
        ) : (
          <LogoMark />
        )}
        <span className="text-[16px] font-semibold leading-none tracking-[-0.03em] text-ink">
          {agencyName ?? 'AI Visibility Brief'}
        </span>
      </span>
    );
    if (website && /^https?:\/\//i.test(website)) {
      return (
        <a href={website} target="_blank" rel="noopener noreferrer" className="inline-flex">
          {inner}
        </a>
      );
    }
    return inner;
  })();

  return (
    <header className="border-b border-line bg-surface/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        {agencyMark}
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[12px] text-ink-3">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.13em]">{dateRange}</span>
          <span className="hidden h-3 w-px bg-line-strong sm:block" aria-hidden />
          <span>
            Prepared for <strong className="font-semibold text-ink">{brandName}</strong>
            <span className="hidden sm:inline"> · {brandDomain}</span>
          </span>
        </div>
      </div>
    </header>
  );
}

function KpiTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
        {label}
      </p>
      <div className="mt-3">
        <p className="text-[30px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums sm:text-[34px]">
          {value}
        </p>
        <p className="mt-2.5 text-[11.5px] leading-snug text-ink-3">{hint}</p>
      </div>
    </div>
  );
}

export default async function PublicReportPage({ params }: ReportPageProps) {
  const { slug } = await params;

  let data: Awaited<ReturnType<typeof getReportData>>;
  try {
    data = await getReportData(slug);
  } catch {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-6">
        <div className="max-w-md rounded-2xl border border-line bg-surface p-7 text-center">
          <LogoMark className="mx-auto h-10 w-10 rounded-xl" />
          <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-ink">
            This report is temporarily unavailable
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">
            The reporting database could not be reached. Please try again in a moment.
          </p>
        </div>
      </div>
    );
  }

  if (!data) notFound();

  const branding = getReportBranding();
  const { report, brand, summary, leaderboard, sources, sovSeries, window, brandNames, runs } = data;
  const { title, body } = splitMarkdownTitle(report.summaryMarkdown);
  const reportTitle = title ?? `${brand.name} — AI Visibility Brief`;

  const colors: Record<string, string> = {};
  brandNames.forEach((name, index) => {
    colors[name] = brandColor(index);
  });

  const primaryShare = summary.shareOfVoice;
  const topRows = leaderboard.filter((row) => row.mentions > 0).slice(0, 4);

  const trend: TrendPoint[] = sovSeries.map((point) => ({
    label: point.label,
    value: Number(point[brand.name] ?? 0),
  }));

  const startLabel = formatDateUtc(window.start);
  const endLabel = formatDateUtc(new Date(window.end.getTime() - 24 * 60 * 60 * 1000));
  const visibleSources = sources.slice(0, 6);
  const agencyName = branding.agencyName;
  const showOpenCiteCredit = !branding.hideOpenCiteBranding;

  return (
    <div className="min-h-screen bg-paper">
      <ReportHeader
        branding={branding}
        brandName={brand.name}
        brandDomain={brand.domain}
        dateRange={report.dateRange}
      />

      <main className="mx-auto w-full max-w-6xl px-5 pb-16 pt-9 sm:px-8 lg:pt-12">
        {/* Hero */}
        <section className="animate-fade-up">
          <p className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-accent-deep">
            <FileText size={13} aria-hidden />
            AI Visibility Brief
            <span className="text-ink-3">· {report.dateRange}</span>
          </p>
          <h1 className="mt-4 max-w-4xl text-[32px] font-semibold leading-[1.06] tracking-[-0.04em] text-ink sm:text-[44px]">
            {reportTitle}
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-2">
            How ChatGPT, Perplexity, Gemini and Claude describe and cite{' '}
            <strong className="font-semibold text-ink">{brand.name}</strong> ({brand.domain}) when
            buyers ask the questions that matter — measured across {data.promptCount} tracked{' '}
            {data.promptCount === 1 ? 'prompt' : 'prompts'} and {formatNumber(summary.runCount)} AI
            answers.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-ink-2">
            <span className="rounded-full border border-line bg-surface px-2.5 py-1">
              Snapshot · {formatDateUtc(report.createdAt)}
            </span>
            <span className="rounded-full border border-line bg-surface px-2.5 py-1">
              Window · {startLabel} – {endLabel}
            </span>
            <span className="rounded-full border border-line bg-surface px-2.5 py-1">
              {formatNumber(summary.runCount)} answers
            </span>
          </div>
        </section>

        {/* KPI band */}
        <section
          aria-label="Report highlights"
          className="mt-8 grid animate-fade-up grid-cols-2 gap-3 lg:grid-cols-4 lg:grid-rows-2"
        >
          <div className="relative col-span-2 flex flex-col justify-between overflow-hidden rounded-2xl bg-night p-5 text-cream shadow-[0_24px_50px_-30px_rgba(25,24,21,0.9)] lg:row-span-2 lg:p-6">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/30 blur-[70px]"
            />
            <div className="relative">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.15em] text-cream-2">
                Share of voice
              </p>
              <div className="mt-3 flex items-end gap-3">
                <p className="text-[54px] font-semibold leading-[0.9] tracking-[-0.05em] tabular-nums lg:text-[68px]">
                  {primaryShare.toFixed(1)}
                  <span className="ml-0.5 text-[26px] font-medium tracking-[-0.02em] text-[#ffb89f] lg:text-[32px]">
                    %
                  </span>
                </p>
              </div>
              <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-cream-2">
                of every tracked brand mention across AI answers in this window names{' '}
                <strong className="font-semibold text-cream">{brand.name}</strong> — compared with{' '}
                {brandNames.length - 1} tracked{' '}
                {brandNames.length - 1 === 1 ? 'competitor' : 'competitors'}.
              </p>
            </div>

            <div className="relative mt-6">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                {topRows.map((row) => (
                  <div
                    key={row.name}
                    className="h-full origin-left animate-bar-grow"
                    style={{
                      width: `${Math.max(row.shareOfVoice, 2)}%`,
                      backgroundColor: colors[row.name] ?? '#8c887c',
                    }}
                    title={`${row.name}: ${row.shareOfVoice.toFixed(1)}%`}
                  />
                ))}
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
                {topRows.map((row) => (
                  <li key={row.name} className="flex min-w-0 items-center gap-2 text-[11.5px]">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: colors[row.name] ?? '#8c887c' }}
                      aria-hidden
                    />
                    <span
                      className={
                        row.isPrimary
                          ? 'truncate font-semibold text-cream'
                          : 'truncate text-cream-2'
                      }
                    >
                      {row.name}
                    </span>
                    <span className="ml-auto shrink-0 font-mono tabular-nums text-cream-2">
                      {row.shareOfVoice.toFixed(1)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <KpiTile
            label="Mention coverage"
            value={formatPercent(summary.mentionCoverage, 0)}
            hint={`${brand.name} appeared in ${formatNumber(summary.primaryRunCount)} of ${formatNumber(summary.runCount)} AI answers.`}
          />
          <KpiTile
            label="Average rank"
            value={summary.averageRank === null ? '—' : formatRank(summary.averageRank)}
            hint={
              summary.averageRank === null
                ? 'No ranked mentions in this window.'
                : 'Mean recommendation position when the brand is cited · lower is better.'
            }
          />
          <KpiTile
            label="Positive sentiment"
            value={formatPercent(summary.positiveRate, 0)}
            hint={`Positive tone in ${formatNumber(summary.positiveCount)} of ${formatNumber(summary.primaryMentions)} mentions of ${brand.name}.`}
          />
          <KpiTile
            label="Citations captured"
            value={formatNumber(summary.citationCount)}
            hint={`${formatNumber(summary.uniqueCitationCount)} unique URLs across ${formatNumber(summary.uniqueDomainCount)} domains.`}
          />
        </section>

        {/* Body */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          <article className="min-w-0 lg:col-span-8">
            <div className="rounded-2xl border border-line bg-surface p-6 shadow-[0_1px_0_rgba(25,24,21,0.03),0_14px_28px_-24px_rgba(25,24,21,0.35)] sm:p-8">
              <div className="report-prose">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
              </div>
            </div>
          </article>

          <aside className="min-w-0 space-y-5 lg:col-span-4">
            {/* Trend */}
            <section className="rounded-2xl border border-line bg-surface p-5">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
                14-day trend
              </p>
              <h2 className="mt-1 text-[15.5px] font-semibold tracking-[-0.015em] text-ink">
                Daily share of voice
              </h2>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-2">
                {brand.name}’s share of tracked brand mentions per UTC day.
              </p>
              <div className="mt-3">
                <ReportTrendChart data={trend} name={brand.name} color={colors[brand.name] ?? '#e2512a'} />
              </div>
            </section>

            {/* Leaderboard */}
            <section className="rounded-2xl border border-line bg-surface p-5">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
                Competitive set
              </p>
              <h2 className="mt-1 text-[15.5px] font-semibold tracking-[-0.015em] text-ink">
                Share of voice by brand
              </h2>
              <ol className="mt-4 space-y-3.5">
                {leaderboard.map((row) => (
                  <li key={row.name}>
                    <div className="flex items-center justify-between gap-3 text-[12.5px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: colors[row.name] ?? '#8c887c' }}
                          aria-hidden
                        />
                        <span
                          className={
                            row.isPrimary ? 'truncate font-semibold text-ink' : 'truncate text-ink-2'
                          }
                        >
                          {row.name}
                        </span>
                        {row.isPrimary ? (
                          <span className="shrink-0 rounded bg-accent-soft px-1.5 py-px font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-accent-deep">
                            Client
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 font-mono text-[12px] font-medium tabular-nums text-ink">
                        {formatPercent(row.shareOfVoice)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-2">
                      <div
                        className="h-full origin-left animate-bar-grow rounded-full"
                        style={{
                          width: `${Math.max(Math.min(100, row.shareOfVoice), row.mentions > 0 ? 3 : 0)}%`,
                          backgroundColor: colors[row.name] ?? '#8c887c',
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {/* Sources */}
            <section className="rounded-2xl border border-line bg-surface p-5">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
                Citation sources
              </p>
              <h2 className="mt-1 text-[15.5px] font-semibold tracking-[-0.015em] text-ink">
                Domains AI cites most
              </h2>
              {visibleSources.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-line-strong bg-paper/50 px-3.5 py-5 text-center text-[12px] text-ink-3">
                  No cited URLs were captured in this window.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {visibleSources.map((source) => {
                    const meta = SOURCE_CATEGORY_META[source.category];
                    return (
                      <li key={source.host}>
                        <div className="flex items-center justify-between gap-2">
                          <a
                            href={source.topUrl}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="truncate text-[12.5px] font-medium text-ink transition hover:text-accent-deep"
                          >
                            {source.host}
                          </a>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-2">
                            {source.citations}×
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-paper-2">
                            <div
                              className="h-full origin-left animate-bar-grow rounded-full bg-ink/70"
                              style={{ width: `${Math.max(Math.min(100, source.share), 3)}%` }}
                            />
                          </div>
                          <span
                            className={`inline-flex shrink-0 rounded-full border px-1.5 py-px text-[9.5px] font-medium leading-4 ${meta.chipClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Export */}
            <section className="rounded-2xl border border-accent/25 bg-accent-soft/50 p-5">
              <p className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-accent-deep">
                <Quote size={11} aria-hidden />
                Audit the raw data
              </p>
              <h2 className="mt-1 text-[15.5px] font-semibold tracking-[-0.015em] text-ink">
                Every answer behind this brief
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">
                One row per engine response with mention status, rank, sentiment, competitors, cited
                URLs and the exact snippet.
              </p>
              <a
                href={`/r/${report.slug}/export`}
                download
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-[13px] font-semibold text-cream shadow-[0_12px_24px_-16px_rgba(25,24,21,0.9)] transition hover:bg-night-3"
              >
                <Download size={14} aria-hidden />
                Download CSV · {formatNumber(runs.length)} rows
              </a>
            </section>
          </aside>
        </div>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-7 text-[12px] text-ink-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>
            Prepared for <strong className="font-medium text-ink-2">{brand.name}</strong> ·{' '}
            {report.dateRange} · snapshot taken {formatDateUtc(report.createdAt)}
          </p>
          {showOpenCiteCredit ? (
            <p className="flex items-center gap-1.5">
              {agencyName ? (
                <>
                  Prepared by <span className="font-medium text-ink-2">{agencyName}</span> with
                </>
              ) : (
                'Powered by'
              )}{' '}
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 font-semibold tracking-[-0.01em] text-ink transition hover:text-accent-deep"
              >
                <LogoMark className="h-4 w-4 rounded-[5px]" />
                OpenCite
              </Link>
            </p>
          ) : agencyName ? (
            <p>
              Prepared by <span className="font-medium text-ink-2">{agencyName}</span>
            </p>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
