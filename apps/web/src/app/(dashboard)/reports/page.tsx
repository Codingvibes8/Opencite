import { ArrowUpRight, Download, ExternalLink, FileText, Palette } from 'lucide-react';
import Link from 'next/link';
import { PageHeader, cardClass } from '@/components/ui/PageHeader';
import { SetupNotice, errorSummary } from '@/components/ui/SetupNotice';
import { getReportBranding } from '@/lib/report-config';
import { getReportsPageData } from '@/lib/queries';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Client reports' };

export default async function ReportsPage() {
  let data: Awaited<ReturnType<typeof getReportsPageData>>;
  try {
    data = await getReportsPageData();
  } catch (error) {
    return <SetupNotice variant="error" detail={errorSummary(error)} />;
  }

  if (!data) return <SetupNotice variant="empty" />;

  const branding = getReportBranding();
  const agencyName = branding.agencyName;
  const hideBranding = branding.hideOpenCiteBranding;

  return (
    <div>
      <PageHeader
        eyebrow="Client reports"
        title="Shareable AI visibility briefs"
        description={`Send clients a clean, read-only brief for ${data.brandName} — no login required. Each report has a stored summary, a share-of-voice trend, top cited sources and a CSV export of every underlying answer.`}
      />

      {data.reports.length === 0 ? (
        <div className={`${cardClass} flex flex-col items-center px-6 py-16 text-center`}>
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-deep">
            <FileText size={22} aria-hidden />
          </span>
          <h2 className="mt-5 text-[19px] font-semibold tracking-[-0.025em] text-ink">
            No reports generated yet
          </h2>
          <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-ink-2">
            Reports are stored snapshots with a public slug. The demo dataset ships with one example
            brief — run <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[12px] text-ink">pnpm db:seed</code>{' '}
            to load it and explore the white-label layout.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.reports.map((report) => {
            const href = `/r/${report.slug}`;
            return (
              <article
                key={report.slug}
                className={`${cardClass} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}
              >
                <div className="flex min-w-0 items-start gap-4">
                  <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-ink-2 sm:inline-flex">
                    <FileText size={19} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-ink-3">
                      {report.dateRange} · published {report.createdAtLabel}
                    </p>
                    <h2 className="mt-1.5 text-[17px] font-semibold leading-snug tracking-[-0.02em] text-ink">
                      {report.title}
                    </h2>
                    <p className="mt-1.5 inline-flex max-w-full items-center gap-1.5 font-mono text-[11.5px] text-ink-3">
                      <span className="truncate">{href}</span>
                      <span className="shrink-0 rounded border border-line bg-paper px-1.5 py-px text-[9.5px] uppercase tracking-[0.08em] text-ink-2">
                        public
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <a
                    href={`${href}/export`}
                    download
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-[12.5px] font-medium text-ink transition hover:bg-white"
                  >
                    <Download size={13} aria-hidden />
                    CSV
                  </a>
                  <Link
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[12.5px] font-semibold text-cream transition hover:bg-night-3"
                  >
                    Open report
                    <ArrowUpRight
                      size={14}
                      className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden
                    />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className={`${cardClass} mt-6 p-5 sm:p-6`}>
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-paper text-ink-2">
            <Palette size={18} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] text-ink">
              White-label these reports for your agency
            </h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-2">
              Set these variables in your environment and restart the web app. They are read at request
              time, so you can brand client reports without touching code or rebuilding.
            </p>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2.5 text-[12.5px] sm:grid-cols-2">
              {[
                ['NEXT_PUBLIC_AGENCY_NAME', 'Wordmark shown in the report header and footer.'],
                ['NEXT_PUBLIC_AGENCY_LOGO_URL', 'Square logo URL (PNG or SVG) shown beside the wordmark.'],
                ['NEXT_PUBLIC_AGENCY_WEBSITE', 'Links the agency name back to your site.'],
                ['NEXT_PUBLIC_HIDE_OPENCITE_BRANDING', 'Set to true to hide “Powered by OpenCite”.'],
              ].map(([key, description]) => (
                <div key={key} className="min-w-0">
                  <dt className="break-all font-mono text-[11px] font-medium text-ink">{key}</dt>
                  <dd className="mt-0.5 text-[12px] text-ink-2">{description}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 inline-flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
              <ExternalLink size={12} aria-hidden />
              {agencyName
                ? `Current branding: ${agencyName}${hideBranding ? ' · OpenCite credit hidden' : ' · OpenCite credit visible'}`
                : `Current branding: OpenCite default${hideBranding ? ' · credit hidden' : ''}`}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
