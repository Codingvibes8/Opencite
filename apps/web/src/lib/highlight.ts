export type HighlightKind = 'plain' | 'brand' | 'competitor' | 'url';

export interface TextSegment {
  kind: HighlightKind;
  text: string;
}

const URL_SOURCE = 'https?:\\/\\/[^\\s<>"\'`)\\]}]+';
const TRAILING_URL_PUNCTUATION = /[.,;:!?]+$/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of names) {
    const name = raw.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(name);
  }
  // Longest names first so "Brightline Agency" wins over a shorter alias.
  return cleaned.sort((a, b) => b.length - a.length).map(escapeRegExp);
}

/**
 * Split an AI response into plain text plus highlighted brand, competitor and URL
 * segments. URLs win over brand names inside them (e.g. northstarstudio.co links).
 */
export function highlightResponse(
  text: string,
  options: { brandNames: readonly string[]; competitorNames: readonly string[] },
): TextSegment[] {
  if (!text) return [];

  const brands = cleanNames(options.brandNames);
  const competitors = cleanNames(options.competitorNames);

  const parts: string[] = [`(${URL_SOURCE})`];
  const kinds: HighlightKind[] = ['url'];
  if (brands.length > 0) {
    parts.push(`(?<![A-Za-z0-9])(${brands.join('|')})(?![A-Za-z0-9])`);
    kinds.push('brand');
  }
  if (competitors.length > 0) {
    // Word-ish boundaries so "Cobalt" does not match inside "CobaltWorks".
    const boundary = `(?<![A-Za-z0-9])(${competitors.join('|')})(?![A-Za-z0-9])`;
    parts.push(boundary);
    kinds.push('competitor');
  }

  const pattern = new RegExp(parts.join('|'), 'gi');
  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      segments.push({ kind: 'plain', text: text.slice(cursor, index) });
    }

    const matched = match[0];
    const groupIndex = kinds.findIndex((_, offset) => match[offset + 1] !== undefined);
    const kind = groupIndex >= 0 ? kinds[groupIndex] ?? 'plain' : 'plain';

    if (kind === 'url') {
      const trimmed = matched.replace(TRAILING_URL_PUNCTUATION, '');
      const trailing = matched.slice(trimmed.length);
      if (trimmed) segments.push({ kind: 'url', text: trimmed });
      if (trailing) segments.push({ kind: 'plain', text: trailing });
    } else {
      segments.push({ kind, text: matched });
    }

    cursor = index + matched.length;
  }

  if (cursor < text.length) {
    segments.push({ kind: 'plain', text: text.slice(cursor) });
  }

  return segments;
}

export interface CitationHighlightOptions {
  brandNames: readonly string[];
  competitorNames: readonly string[];
}

/** Map URLs cited by a run to their category using the same rules as response text. */
export function classifyCitationUrl(url: string, options: CitationHighlightOptions): HighlightKind {
  const lower = url.toLowerCase();
  for (const name of options.brandNames) {
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (slug.length >= 4 && lower.replace(/[^a-z0-9]+/g, '').includes(slug)) return 'brand';
  }
  for (const name of options.competitorNames) {
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (slug.length >= 4 && lower.replace(/[^a-z0-9]+/g, '').includes(slug)) return 'competitor';
  }
  return 'url';
}
