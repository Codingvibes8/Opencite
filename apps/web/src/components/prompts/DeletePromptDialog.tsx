'use client';

import { CircleAlert, Loader2, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { truncate } from '@/lib/format';

export function DeletePromptDialog({
  promptId,
  queryText,
  runCount,
  onClose,
  onDeleted,
}: {
  promptId: string;
  queryText: string;
  runCount: number;
  onClose: () => void;
  onDeleted: (promptId: string) => void;
}) {
  const titleId = useId();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [deleting, onClose]);

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      const response = await fetch(`/api/prompts/${promptId}`, { method: 'DELETE' });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(data?.error ?? 'The prompt could not be deleted. Please try again.');
        return;
      }
      onDeleted(promptId);
    } catch {
      setError('Network error — could not reach the OpenCite server. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-night/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !deleting) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[440px] animate-fade-up rounded-t-2xl border border-line bg-surface p-6 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.6)] sm:rounded-2xl"
      >
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-negative-soft text-negative">
            <Trash2 size={18} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-[18px] font-semibold tracking-[-0.02em] text-ink">
              Delete this prompt?
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
              “{truncate(queryText, 110)}”
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            aria-label="Close dialog"
            className="-mr-1 rounded-lg p-1.5 text-ink-3 transition hover:bg-paper-2 hover:text-ink disabled:opacity-50"
          >
            <X size={16} aria-hidden />
          </button>
        </div>

        <p className="mt-4 rounded-xl border border-line bg-paper/70 px-3.5 py-3 text-[12.5px] leading-relaxed text-ink-2">
          {runCount > 0
            ? `This also permanently deletes ${runCount} stored ${runCount === 1 ? 'run' : 'runs'} and their extracted mentions. Existing report snapshots are not changed.`
            : 'This prompt has no stored runs yet. Reports that already exist are not changed.'}
        </p>

        {error ? (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-negative/25 bg-negative-soft px-3 py-2.5 text-[12.5px] leading-relaxed text-negative-deep"
          >
            <CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-surface px-3.5 text-[12.5px] font-medium text-ink transition hover:bg-white disabled:opacity-50"
          >
            Keep prompt
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={deleting}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-negative px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-negative-deep disabled:cursor-not-allowed disabled:opacity-60"
          >
            {deleting ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Trash2 size={13} aria-hidden />}
            {deleting ? 'Deleting…' : 'Delete prompt'}
          </button>
        </div>
      </div>
    </div>
  );
}
