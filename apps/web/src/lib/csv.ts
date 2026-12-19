import type { RunLike } from './metrics';

export type CsvValue = string | number | boolean | null | undefined;

/** RFC 4180 field escaping: quote fields containing commas, quotes or newlines. */
export function csvEscape(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  const raw = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function toCsv(rows: ReadonlyArray<readonly CsvValue[]>): string {
  return `${rows.map((row) => row.map(csvEscape).join(',')).join('\r\n')}\r\n`;
}

export interface ReportCsvRow {
  prompt: string;
  intent: string;
  engine: string;
  executedAt: Date | string;
  brandMentioned: boolean;
  rankPosition: number | null;
  sentiment: string | null;
  competitors: readonly string[];
  citations: readonly string[];
  latencyMs: number;
  tokenCost: number;
  brandSnippet: string | null;
}

export const REPORT_CSV_HEADERS = [
  'Prompt',
  'Intent',
  'Engine',
  'Executed At (UTC)',
  'Brand Mentioned',
  'Rank Position',
  'Primary Sentiment',
  'Competitors Mentioned',
  'Cited URLs',
  'Brand Mention Snippet',
  'Latency (ms)',
  'Token Cost (USD)',
] as const;

/** One row per engine run so clients can audit every answer behind the report. */
export function buildReportCsv(rows: readonly ReportCsvRow[]): string {
  const lines: CsvValue[][] = [[...REPORT_CSV_HEADERS]];
  for (const row of rows) {
    const executedAt =
      row.executedAt instanceof Date ? row.executedAt.toISOString() : new Date(row.executedAt).toISOString();
    lines.push([
      row.prompt,
      row.intent,
      row.engine,
      executedAt,
      row.brandMentioned,
      row.rankPosition,
      row.sentiment ?? '',
      row.competitors.join('; '),
      row.citations.join(' '),
      row.brandSnippet ?? '',
      Math.round(row.latencyMs),
      row.tokenCost.toFixed(6),
    ]);
  }
  return toCsv(lines);
}

/** Map prompt-level runs (with extracted mentions) to CSV rows for the public report export. */
export function toReportCsvRows(runs: readonly RunLike[]): ReportCsvRow[] {
  return runs.map((run) => {
    const primary = run.mentions.find((mention) => mention.isPrimaryBrand);
    const competitors = run.mentions.filter((mention) => !mention.isPrimaryBrand);
    return {
      prompt: run.prompt?.queryText ?? '',
      intent: run.prompt?.intent ?? '',
      engine: run.engine,
      executedAt: run.executedAt,
      brandMentioned: Boolean(primary),
      rankPosition: primary?.position ?? null,
      sentiment: primary?.sentiment ?? null,
      competitors: competitors.map((competitor) =>
        competitor.position !== null ? `${competitor.brandName} (#${competitor.position})` : competitor.brandName,
      ),
      citations: [...run.citations],
      latencyMs: run.latencyMs,
      tokenCost: run.tokenCost,
      brandSnippet: primary?.snippet ?? null,
    } satisfies ReportCsvRow;
  });
}

export function buildReportCsvFromRuns(runs: readonly RunLike[]): string {
  const rows = toReportCsvRows(runs).sort((a, b) => {
    const promptCompare = a.prompt.localeCompare(b.prompt);
    if (promptCompare !== 0) return promptCompare;
    const timeA = a.executedAt instanceof Date ? a.executedAt.getTime() : new Date(a.executedAt).getTime();
    const timeB = b.executedAt instanceof Date ? b.executedAt.getTime() : new Date(b.executedAt).getTime();
    return timeA - timeB;
  });
  return buildReportCsv(rows);
}
