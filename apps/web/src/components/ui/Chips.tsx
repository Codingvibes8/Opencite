import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import {
  INTENT_META,
  SENTIMENT_META,
  type PromptIntent,
  type Sentiment,
} from '@/lib/engines';

export function IntentChip({
  intent,
  className,
  withDot = true,
}: {
  intent: PromptIntent;
  className?: string;
  withDot?: boolean;
}) {
  const meta = INTENT_META[intent] ?? INTENT_META.informational;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5',
        meta.chipClass,
        className,
      )}
    >
      {withDot ? <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} aria-hidden /> : null}
      {meta.label}
    </span>
  );
}

export function SentimentChip({
  sentiment,
  className,
}: {
  sentiment: Sentiment;
  className?: string;
}) {
  const meta = SENTIMENT_META[sentiment] ?? SENTIMENT_META.neutral;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5',
        meta.chipClass,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} aria-hidden />
      {meta.label}
    </span>
  );
}

export function MonoTag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border border-line bg-paper px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink-2',
        className,
      )}
    >
      {children}
    </span>
  );
}
