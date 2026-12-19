'use client';

import { CircleAlert, Loader2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { EngineMark } from '@/components/ui/EngineBadge';
import { cn } from '@/lib/cn';
import {
  ENGINE_IDS,
  ENGINE_META,
  INTENT_IDS,
  INTENT_META,
  SCHEDULE_IDS,
  SCHEDULE_META,
  type EngineId,
  type PromptIntent,
  type PromptSchedule,
} from '@/lib/engines';

export interface PromptFormValues {
  queryText: string;
  intent: PromptIntent;
  engines: EngineId[];
  schedule: PromptSchedule;
}

export interface SavedPrompt {
  id: string;
  queryText: string;
  intent: PromptIntent;
  engines: EngineId[];
  schedule: PromptSchedule;
  createdAt?: string;
}

const MIN_LENGTH = 8;
const MAX_LENGTH = 400;

const EMPTY_FORM: PromptFormValues = {
  queryText: '',
  intent: 'transactional',
  engines: ['chatgpt', 'perplexity', 'gemini', 'claude'],
  schedule: 'weekly',
};

export function PromptDialog({
  mode,
  initial,
  onClose,
  onSaved,
}: {
  mode: 'create' | 'edit';
  initial?: PromptFormValues & { id: string };
  onClose: () => void;
  onSaved: (prompt: SavedPrompt, mode: 'create' | 'edit') => void;
}) {
  const titleId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [values, setValues] = useState<PromptFormValues>(() =>
    initial
      ? {
          queryText: initial.queryText,
          intent: initial.intent,
          engines: initial.engines,
          schedule: initial.schedule,
        }
      : EMPTY_FORM,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => {
      const field = textareaRef.current;
      if (!field) return;
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    }, 30);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const trimmed = values.queryText.trim();
  const tooShort = trimmed.length < MIN_LENGTH;
  const noEngines = values.engines.length === 0;
  const canSubmit = !submitting && !tooShort && !noEngines;

  const toggleEngine = (engine: EngineId) => {
    setValues((current) => {
      const selected = current.engines.includes(engine);
      const next = selected
        ? current.engines.filter((item) => item !== engine)
        : [...current.engines, engine];
      return {
        ...current,
        engines: ENGINE_IDS.filter((id) => next.includes(id)),
      };
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError(null);
    try {
      const endpoint = mode === 'edit' && initial ? `/api/prompts/${initial.id}` : '/api/prompts';
      const response = await fetch(endpoint, {
        method: mode === 'edit' ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queryText: trimmed,
          intent: values.intent,
          engines: values.engines,
          schedule: values.schedule,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { prompt?: SavedPrompt; error?: string }
        | null;

      if (!response.ok || !data?.prompt) {
        setError(data?.error ?? 'The prompt could not be saved. Please try again.');
        return;
      }
      onSaved(data.prompt, mode);
    } catch {
      setError('Network error — could not reach the OpenCite server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-night/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[92vh] w-full max-w-[600px] animate-fade-up flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-[0_40px_90px_-30px_rgba(0,0,0,0.6)] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 pb-4 pt-5">
          <div>
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.15em] text-ink-3">
              {mode === 'create' ? 'New tracked prompt' : 'Edit tracked prompt'}
            </p>
            <h2 id={titleId} className="mt-1 text-[20px] font-semibold tracking-[-0.025em] text-ink">
              {mode === 'create' ? 'What should we ask the engines?' : 'Update this prompt'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
            className="-mr-1 rounded-lg p-1.5 text-ink-3 transition hover:bg-paper-2 hover:text-ink disabled:opacity-50"
          >
            <X size={17} aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="thin-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
            {/* Query text */}
            <div>
              <label
                htmlFor="prompt-query"
                className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-ink-3"
              >
                Prompt text
              </label>
              <textarea
                id="prompt-query"
                ref={textareaRef}
                value={values.queryText}
                onChange={(event) =>
                  setValues((current) => ({ ...current, queryText: event.target.value }))
                }
                rows={3}
                maxLength={MAX_LENGTH + 40}
                placeholder="e.g. Who are the best web design agencies in Austin for a B2B SaaS company?"
                className="mt-2 w-full resize-none rounded-xl border border-line-strong bg-white px-3.5 py-3 text-[14px] leading-relaxed text-ink shadow-[inset_0_1px_2px_rgba(25,24,21,0.04)] transition placeholder:text-ink-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
              />
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10.5px] text-ink-3">
                <span>Ask it the way a real buyer or researcher would.</span>
                <span className={cn(trimmed.length > MAX_LENGTH && 'text-negative')}>
                  {trimmed.length}/{MAX_LENGTH}
                </span>
              </div>
            </div>

            {/* Intent */}
            <fieldset>
              <legend className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-ink-3">
                Intent tag
              </legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {INTENT_IDS.map((intent) => {
                  const meta = INTENT_META[intent];
                  const active = values.intent === intent;
                  return (
                    <button
                      key={intent}
                      type="button"
                      onClick={() => setValues((current) => ({ ...current, intent }))}
                      aria-pressed={active}
                      className={cn(
                        'rounded-xl border px-3 py-2.5 text-left transition duration-150',
                        active
                          ? 'border-ink bg-ink text-cream shadow-[0_8px_18px_-12px_rgba(25,24,21,0.8)]'
                          : 'border-line bg-white text-ink hover:border-line-strong hover:bg-paper/60',
                      )}
                    >
                      <span className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                        <span
                          className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-accent' : meta.dotClass)}
                          aria-hidden
                        />
                        {meta.label}
                      </span>
                      <span
                        className={cn(
                          'mt-1 block text-[11px] leading-snug',
                          active ? 'text-cream-2' : 'text-ink-3',
                        )}
                      >
                        {meta.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Engines */}
            <fieldset>
              <legend className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-ink-3">
                Target engines
              </legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ENGINE_IDS.map((engine) => {
                  const meta = ENGINE_META[engine];
                  const active = values.engines.includes(engine);
                  return (
                    <button
                      key={engine}
                      type="button"
                      onClick={() => toggleEngine(engine)}
                      aria-pressed={active}
                      className={cn(
                        'flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition duration-150',
                        active
                          ? 'border-accent/45 bg-accent-soft/60'
                          : 'border-line bg-white hover:border-line-strong hover:bg-paper/60',
                      )}
                    >
                      <EngineMark engine={engine} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-ink">{meta.label}</span>
                        <span className="block truncate font-mono text-[10.5px] text-ink-3">
                          {meta.envVar}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold transition',
                          active
                            ? 'border-accent bg-accent text-white'
                            : 'border-line-strong bg-white text-transparent',
                        )}
                        aria-hidden
                      >
                        ✓
                      </span>
                    </button>
                  );
                })}
              </div>
              {noEngines ? (
                <p className="mt-2 text-[12px] font-medium text-negative">Pick at least one engine.</p>
              ) : (
                <p className="mt-2 text-[11.5px] text-ink-3">
                  Engines without a BYOK key in the worker are skipped, not charged.
                </p>
              )}
            </fieldset>

            {/* Schedule */}
            <fieldset>
              <legend className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-ink-3">
                Cadence
              </legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {SCHEDULE_IDS.map((schedule) => {
                  const meta = SCHEDULE_META[schedule];
                  const active = values.schedule === schedule;
                  return (
                    <button
                      key={schedule}
                      type="button"
                      onClick={() => setValues((current) => ({ ...current, schedule }))}
                      aria-pressed={active}
                      className={cn(
                        'rounded-xl border px-3 py-2.5 text-left transition duration-150',
                        active
                          ? 'border-ink bg-paper text-ink shadow-[inset_0_0_0_1px_var(--color-ink)]'
                          : 'border-line bg-white text-ink hover:border-line-strong hover:bg-paper/60',
                      )}
                    >
                      <span className="text-[13px] font-semibold">{meta.label}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-ink-3">{meta.hint}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-negative/25 bg-negative-soft px-3 py-2.5 text-[12.5px] leading-relaxed text-negative-deep"
              >
                <CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line bg-paper/50 px-6 py-4">
            <p className="hidden text-[11.5px] text-ink-3 sm:block">
              {values.engines.length} of 4 engines · {SCHEDULE_META[values.schedule].label.toLowerCase()}
            </p>
            <div className="ml-auto flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-surface px-3.5 text-[12.5px] font-medium text-ink transition hover:bg-white disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-[12.5px] font-semibold text-white shadow-[0_8px_18px_-10px_rgba(226,81,42,0.9)] transition hover:bg-[#cf4520] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null}
                {submitting
                  ? 'Saving…'
                  : mode === 'create'
                    ? 'Add prompt'
                    : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
