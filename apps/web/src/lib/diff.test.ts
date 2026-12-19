import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diffWords, tokenizeWords } from './diff';

function textOf(tokens: Array<{ type: string; text: string }>, include: string[]): string {
  return tokens
    .filter((token) => include.includes(token.type))
    .map((token) => token.text)
    .join('');
}

test('tokenizeWords round-trips whitespace exactly', () => {
  const input = 'Hello  world,\n\nsecond line.';
  assert.equal(tokenizeWords(input).join(''), input);
});

test('diffWords aligns shared wording and marks additions and removals', () => {
  const previous = 'Try Northstar Studio for local SEO and web design.';
  const next = 'Try Northstar Studio for local SEO, paid media, and web design.';

  const diff = diffWords(previous, next);
  assert.equal(diff.hasChanges, true);
  assert.equal(textOf(diff.previous, ['same', 'removed']), previous);
  assert.equal(textOf(diff.next, ['same', 'added']), next);

  const added = diff.next.filter((token) => token.type === 'added').map((token) => token.text).join('');
  const removed = diff.previous.filter((token) => token.type === 'removed').map((token) => token.text).join('');
  assert.match(added, /paid media/);
  assert.ok(diff.addedWords >= 2);
  assert.ok(!removed.includes('Northstar'), 'unchanged brand wording stays aligned');
  assert.ok(!added.includes('Northstar'), 'unchanged brand wording stays aligned');
  assert.equal(removed.trim(), '', 'purely additive edits remove nothing');

  // Punctuation-only edits do not count as added or removed words.
  const punctuation = diffWords('Northstar Studio.', 'Northstar Studio');
  assert.equal(punctuation.addedWords, 0);
  assert.equal(punctuation.removedWords, 0);
  assert.equal(punctuation.hasChanges, false);
});

test('diffWords reports no changes for identical responses', () => {
  const diff = diffWords('Same answer here.', 'Same answer here.');
  assert.equal(diff.hasChanges, false);
  assert.equal(diff.addedWords, 0);
  assert.equal(diff.removedWords, 0);
  assert.deepEqual(diff.next, [{ type: 'same', text: 'Same answer here.' }]);
});

test('diffWords handles completely different responses', () => {
  const diff = diffWords('Alpha beta.', 'Gamma delta.');
  assert.equal(diff.hasChanges, true);
  assert.equal(textOf(diff.previous, ['same', 'removed']), 'Alpha beta.');
  assert.equal(textOf(diff.next, ['same', 'added']), 'Gamma delta.');
  assert.ok(diff.next.some((token) => token.type === 'added'));
  assert.equal(diff.removedWords, 2);
  assert.equal(diff.addedWords, 2);
});
