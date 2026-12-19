export type DiffTokenType = 'same' | 'added' | 'removed';

export interface DiffToken {
  type: DiffTokenType;
  text: string;
}

export interface WordDiff {
  /** Tokens to render on the "previous" side (same + removed). */
  previous: DiffToken[];
  /** Tokens to render on the "latest" side (same + added). */
  next: DiffToken[];
  hasChanges: boolean;
  addedWords: number;
  removedWords: number;
}

/**
 * Split into word, whitespace and punctuation tokens so joining a side reconstructs
 * the original text exactly while punctuation edits stay small.
 */
export function tokenizeWords(text: string): string[] {
  if (!text) return [];
  return text.split(/(\s+|[.,;:!?()]+)/).filter((token) => token.length > 0);
}

function pushToken(list: DiffToken[], type: DiffTokenType, text: string): void {
  if (!text) return;
  const last = list[list.length - 1];
  if (last && last.type === type) {
    last.text += text;
  } else {
    list.push({ type, text });
  }
}

const MAX_LCS_CELLS = 1_500_000;

/**
 * Word-level diff between two AI responses. Uses an LCS table so unchanged text
 * stays aligned on both sides; falls back to a block replacement for huge inputs.
 */
export function diffWords(previousText: string, nextText: string): WordDiff {
  const a = tokenizeWords(previousText);
  const b = tokenizeWords(nextText);
  const previous: DiffToken[] = [];
  const next: DiffToken[] = [];
  let addedWords = 0;
  let removedWords = 0;

  const isWord = (text: string) => /[A-Za-z0-9]/.test(text);
  const addNext = (type: DiffTokenType, text: string) => {
    pushToken(next, type, text);
    if (type === 'added' && isWord(text)) addedWords += 1;
  };
  const addPrevious = (type: DiffTokenType, text: string) => {
    pushToken(previous, type, text);
    if (type === 'removed' && isWord(text)) removedWords += 1;
  };

  const n = a.length;
  const m = b.length;

  if (n * m > MAX_LCS_CELLS) {
    if (previousText) addPrevious('removed', previousText);
    if (nextText) addNext('added', nextText);
    return {
      previous,
      next,
      hasChanges: previousText !== nextText,
      addedWords: b.filter(isWord).length,
      removedWords: a.filter(isWord).length,
    };
  }

  // dp[i][j] = LCS length of a[i..] and b[j..]
  const width = m + 1;
  const dp = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i * width + j] = (dp[(i + 1) * width + (j + 1)] ?? 0) + 1;
      } else {
        const skipA = dp[(i + 1) * width + j] ?? 0;
        const skipB = dp[i * width + (j + 1)] ?? 0;
        dp[i * width + j] = Math.max(skipA, skipB);
      }
    }
  }

  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const tokenA = a[i] as string;
    const tokenB = b[j] as string;
    if (tokenA === tokenB) {
      addPrevious('same', tokenA);
      addNext('same', tokenA);
      i += 1;
      j += 1;
    } else if ((dp[(i + 1) * width + j] ?? 0) >= (dp[i * width + (j + 1)] ?? 0)) {
      addPrevious('removed', tokenA);
      i += 1;
    } else {
      addNext('added', tokenB);
      j += 1;
    }
  }
  while (i < n) {
    addPrevious('removed', a[i] as string);
    i += 1;
  }
  while (j < m) {
    addNext('added', b[j] as string);
    j += 1;
  }

  return {
    previous,
    next,
    hasChanges: addedWords > 0 || removedWords > 0,
    addedWords,
    removedWords,
  };
}
