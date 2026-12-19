'use client';

import {
  CalendarDays,
  Check,
  MessageSquareText,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RunAllButtonGhost, RunPromptButton } from '@/components/runs/RunButtons';
import { IntentChip, MonoTag } from '@/components/ui/Chips';
import { EngineBadge } from '@/components/ui/EngineBadge';
import { PageHeader, cardClass } from '@/components/ui/PageHeader';
import { cn } from '@/lib/cn';
import {
  ENGINE_IDS,
  SCHEDULE_META,
  isEngineId,
  isPromptIntent,
  type EngineId,
} from '@/lib/engines';
import { formatNumber, pluralize } from '@/lib/format';
import type { PromptListRow } from '@/lib/queries';
import { DeletePromptDialog } from './DeletePromptDialog';
import { PromptDialog, type PromptFormValues, type SavedPrompt } from './PromptDialog';

function normalizeEngines(values: readonly string[]): EngineId[] {
  const selected = new Set(values.filter(isEngineId));
  return ENGINE_IDS.filter((engine) => selected.has(engine));
}

export function PromptsManager({
  brandName,
  initialPrompts,
}: {
  brandName: string;
  initialPrompts: PromptListRow[];
}) {
  const router = useRouter();
  const [prompts, setPrompts] = useState(initialPrompts);
  const [dialog, setDialog] = useState<
    { mode: 'create' } | { mode: 'edit'; prompt: PromptListRow } | null
  >(null);
  const [deleting, setDeleting] = useState<PromptListRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | null>(null);

  // Server refreshes (e.g. after a run finishes) flow back into local state.
  useEffect(() => {
    setPrompts(initialPrompts);
  }, [initialPrompts]);

  useEffect(
    () => () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  const flash = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3600);
  }, []);

  const closeDialog = useCallback(() => setDialog(null), []);
  const closeDelete = useCallback(() => setDeleting(null), []);

  const handleSaved = useCallback(
    (saved: SavedPrompt, mode: 'create' | 'edit') => {
      const intent = isPromptIntent(saved.intent) ? saved.intent : 'informational';
      const engines = normalizeEngines(saved.engines);
      if (mode === 'create') {
        const row: PromptListRow = {
          id: saved.id,
          queryText: saved.queryText,
          intent,
          engines,
          schedule: saved.schedule,
          runCount: 0,
          lastRunAt: null,
          lastRunLabel: 'Never',
          createdAt: saved.createdAt ?? new Date().toISOString(),
        };
        setPrompts((current) => [...current, row]);
        flash('Prompt added. Run it now to capture your first answers.');
      } else {
        setPrompts((current) =>
          current.map((prompt) =>
            prompt.id === saved.id
              ? { ...prompt, queryText: saved.queryText, intent, engines, schedule: saved.schedule }
              : prompt,
          ),
        );
        flash('Prompt updated.');
      }
      setDialog(null);
      router.refresh();
    },
    [flash, router],
  );

  const handleDeleted = useCallback(
    (promptId: string) => {
      setPrompts((current) => current.filter((prompt) => prompt.id !== promptId));
      setDeleting(null);
      flash('Prompt deleted.');
      router.refresh();
    },
    [flash, router],
  );

  const stats = useMemo(() => {
    let targets = 0;
    let daily = 0;
    for (const prompt of prompts) {
      targets += prompt.engines.length;
      if (prompt.schedule === 'daily') daily += 1;
    }
    return { targets, daily };
  }, [prompts]);

  const editInitial: (PromptFormValues & { id: string }) | undefined =
    dialog?.mode === 'edit'
      ? {
          id: dialog.prompt.id,
          queryText: dialog.prompt.queryText,
          intent: dialog.prompt.intent,
          engines: dialog.prompt.engines,
          schedule: dialog.prompt.schedule,
        }
      : undefined;

  return (
    <div>
      <PageHeader
        eyebrow="Prompt library"
        title="Prompts you track"
        description={`The buying questions and research prompts OpenCite asks ChatGPT, Perplexity, Gemini and Claude on behalf of ${brandName}. Each prompt can target a different set of engines and cadence.`}
        actions={
          <>
            {prompts.length > 0 ? <RunAllButtonGhost label="Run all prompts" /> : null}
            <button
              type="button"
              onClick={() => setDialog({ mode: 'create' })}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-[13px] font-semibold text-cream shadow-[0_10px_22px_-14px_rgba(25,24,21,0.9)] transition hover:bg-night-3 active:translate-y-px"
            >
              <Plus size={15} strokeWidth={2.2} aria-hidden />
              New prompt
            </button>
          </>
        }
      />

      {/* Summary strip */}
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-ink-2">
        <span className="inline-flex items-center gap-1.5">
          <MessageSquareText size={13} className="text-ink-3" aria-hidden />
          <strong className="font-semibold text-ink">{prompts.length}</strong>{' '}
          {pluralize(prompts.length, 'prompt')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1 w-1 rounded-full bg-ink-3" aria-hidden />
          <strong className="font-semibold text-ink">{stats.targets}</strong> engine{' '}
          {pluralize(stats.targets, 'target')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays size={13} className="text-ink-3" aria-hidden />
          <strong className="font-semibold text-ink">{stats.daily}</strong> daily ·{' '}
          <strong className="font-semibold text-ink">{prompts.length - stats.daily}</strong> weekly
        </span>
      </div>

      {notice ? (
        <div
          role="status"
          className="mb-4 flex animate-fade-in items-center gap-2 rounded-xl border border-positive/25 bg-positive-soft px-3.5 py-2.5 text-[12.5px] font-medium text-positive-deep"
        >
          <Check size={14} strokeWidth={2.4} aria-hidden />
          {notice}
        </div>
      ) : null}

      {prompts.length === 0 ? (
        <div
          className={cn(
            cardClass,
            'flex flex-col items-center justify-center px-6 py-16 text-center',
          )}
        >
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-deep">
            <MessageSquareText size={22} aria-hidden />
          </span>
          <h2 className="mt-5 text-[19px] font-semibold tracking-[-0.025em] text-ink">
            No prompts yet
          </h2>
          <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-ink-2">
            Start with the questions your best customers type into AI assistants — “best [category] in
            [city]”, “X vs Y”, or “how much does [service] cost?”.
          </p>
          <button
            type="button"
            onClick={() => setDialog({ mode: 'create' })}
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-[13px] font-semibold text-white shadow-[0_10px_22px_-12px_rgba(226,81,42,0.9)] transition hover:bg-[#cf4520]"
          >
            <Plus size={15} strokeWidth={2.2} aria-hidden />
            Create your first prompt
          </button>
        </div>
      ) : (
        <section className={cn(cardClass, 'overflow-hidden')} aria-label="Tracked prompts">
          <div className="hidden grid-cols-[minmax(0,1fr)_170px_120px_132px] gap-4 border-b border-line bg-paper/60 px-5 py-2.5 lg:grid">
            {['Prompt', 'Target engines', 'Last run', 'Actions'].map((label, index) => (
              <span
                key={label}
                className={cn(
                  'font-mono text-[10px] font-medium uppercase tracking-[0.13em] text-ink-3',
                  index === 3 && 'text-right',
                )}
              >
                {label}
              </span>
            ))}
          </div>

          <ul className="divide-y divide-line">
            {prompts.map((prompt) => (
              <li
                key={prompt.id}
                className="group grid grid-cols-1 gap-3.5 px-5 py-4 transition-colors hover:bg-white/50 lg:grid-cols-[minmax(0,1fr)_170px_120px_132px] lg:items-center lg:gap-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <IntentChip intent={prompt.intent} />
                    <MonoTag>{SCHEDULE_META[prompt.schedule]?.label ?? prompt.schedule}</MonoTag>
                  </div>
                  <p className="mt-2 text-[14.5px] font-medium leading-snug tracking-[-0.005em] text-ink">
                    {prompt.queryText}
                  </p>
                  <p className="mt-1.5 font-mono text-[10.5px] text-ink-3">
                    {formatNumber(prompt.runCount)} stored {pluralize(prompt.runCount, 'run')}
                    <span className="lg:hidden"> · last run {prompt.lastRunLabel}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  {prompt.engines.length > 0 ? (
                    prompt.engines.map((engine) => (
                      <EngineBadge key={engine} engine={engine} size="sm" showLabel={false} />
                    ))
                  ) : (
                    <span className="text-[11.5px] text-ink-3">No engines</span>
                  )}
                  <span className="font-mono text-[10.5px] text-ink-3 lg:hidden">
                    {prompt.engines.length} {pluralize(prompt.engines.length, 'engine')}
                  </span>
                </div>

                <div className="hidden font-mono text-[11.5px] text-ink-2 lg:block">
                  {prompt.lastRunLabel}
                </div>

                <div className="flex items-center gap-1.5 lg:justify-end">
                  <RunPromptButton promptId={prompt.id} engineCount={prompt.engines.length} />
                  <button
                    type="button"
                    onClick={() => setDialog({ mode: 'edit', prompt })}
                    aria-label={`Edit prompt: ${prompt.queryText}`}
                    title="Edit prompt"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-2 transition hover:border-line-strong hover:bg-white hover:text-ink"
                  >
                    <Pencil size={13} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(prompt)}
                    aria-label={`Delete prompt: ${prompt.queryText}`}
                    title="Delete prompt"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-2 transition hover:border-negative/40 hover:bg-negative-soft hover:text-negative-deep"
                  >
                    <Trash2 size={13} aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-4 text-[12px] leading-relaxed text-ink-3">
        Scheduled runs follow each prompt’s cadence: <strong className="font-medium text-ink-2">daily</strong>{' '}
        prompts run once per UTC day and <strong className="font-medium text-ink-2">weekly</strong> prompts
        once every 7 days. Manual runs always query every target engine regardless of cadence.
      </p>

      {dialog ? (
        <PromptDialog
          mode={dialog.mode}
          {...(editInitial ? { initial: editInitial } : {})}
          onClose={closeDialog}
          onSaved={handleSaved}
        />
      ) : null}

      {deleting ? (
        <DeletePromptDialog
          promptId={deleting.id}
          queryText={deleting.queryText}
          runCount={deleting.runCount}
          onClose={closeDelete}
          onDeleted={handleDeleted}
        />
      ) : null}
    </div>
  );
}
