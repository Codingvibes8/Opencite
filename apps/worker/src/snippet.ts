function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanLine(line: string): string {
  return line
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
    .replace(/\*\*|__/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncateText(value: string, maxLength: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Pull a faithful excerpt from an engine response for the primary-brand mention row.
 * Prefers the first line that names the brand (or an alias); falls back to the first
 * substantive line so the dashboard always has readable context.
 */
export function findBrandSnippet(
  rawResponse: string,
  brandNames: readonly string[],
  maxLength = 420,
): string {
  const names = [...new Set(brandNames.map((name) => name.trim()).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );

  const namePattern =
    names.length > 0
      ? new RegExp(
          names.map((name) => `(?<![A-Za-z0-9])${escapeRegExp(name)}(?![A-Za-z0-9])`).join('|'),
          'i',
        )
      : null;

  const lines = rawResponse
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((line) => line.length > 0);

  if (namePattern) {
    const match = lines.find((line) => namePattern.test(line));
    if (match) return truncateText(match, maxLength);
  }

  const substantive = lines.find((line) => line.length >= 40 && !/^sources?:$/i.test(line));
  if (substantive) return truncateText(substantive, maxLength);

  const fallback = cleanLine(rawResponse);
  if (fallback) return truncateText(fallback, maxLength);
  return 'Mentioned in the response.';
}
