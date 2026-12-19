'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { highlightResponse } from '@/lib/highlight';

const COLLAPSE_THRESHOLD = 1500;
const COLLAPSED_CHARS = 1100;

/**
 * Raw AI answer with brand, competitor and URL spans highlighted. Text is rendered
 * verbatim (whitespace preserved) — no HTML injection from model output.
 */
export function ResponseBody({
  text,
  brandNames,
  competitorNames,
  className,
}: {
  text: string;
  brandNames: readonly string[];
  competitorNames: readonly string[];
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const segments = useMemo(
    () => highlightResponse(text, { brandNames, competitorNames }),
    [text, brandNames, competitorNames],
  );

  const isLong = text.length > COLLAPSE_THRESHOLD;
  const collapsed = isLong && !expanded;
  const visible = useMemo(() => {
    if (!collapsed) return segments;
    const output: typeof segments = [];
    let remaining = COLLAPSED_CHARS;
    for (const segment of segments) {
      if (remaining <= 0) break;
      if (segment.text.length <= remaining) {
        output.push(segment);
        remaining -= segment.text.length;
      } else {
        output.push({ kind: segment.kind, text: `${segment.text.slice(0, remaining).trimEnd()}…` });
        remaining = 0;
      }
    }
    return output;
  }, [collapsed, segments]);

  return (
    <div className={className}>
      <div className="relative">
        <p className="whitespace-pre-wrap break-words text-[13px] leading-[1.72] text-ink-2">
          {visible.map((segment, index) => {
            const key = `${index}-${segment.kind}`;
            if (segment.kind === 'brand') {
              return (
                <mark
                  key={key}
                  className="rounded-[3px] bg-accent-soft px-1 py-px font-medium text-accent-deep decoration-accent/50 underline-offset-2 box-decoration-clone"
                >
                  {segment.text}
                </mark>
              );
            }
            if (segment.kind === 'competitor') {
              return (
                <mark
                  key={key}
                  className="rounded-[3px] bg-blue-soft px-1 py-px font-medium text-blue-deep box-decoration-clone"
                >
                  {segment.text}
                </mark>
              );
            }
            if (segment.kind === 'url') {
              return (
                <a
                  key={key}
                  href={segment.text}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="break-all font-mono text-[11.5px] text-blue-deep underline decoration-blue/40 underline-offset-2 transition hover:decoration-blue"
                >
                  {segment.text}
                </a>
              );
            }
            return <span key={key}>{segment.text}</span>;
          })}
        </p>
        {collapsed ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-surface via-surface/80 to-transparent"
          />
        ) : null}
      </div>
      {isLong ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className={cn(
            'mt-2 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-medium text-accent-deep transition hover:bg-accent-soft/60',
          )}
        >
          {expanded ? (
            <>
              Collapse answer <ChevronUp size={13} aria-hidden />
            </>
          ) : (
            <>
              Show full answer ({text.length.toLocaleString('en-US')} chars){' '}
              <ChevronDown size={13} aria-hidden />
            </>
          )}
        </button>
      ) : null}
    </div>
  );
}
