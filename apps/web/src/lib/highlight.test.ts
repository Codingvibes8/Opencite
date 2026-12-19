import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyCitationUrl, highlightResponse } from './highlight';

const OPTIONS = {
  brandNames: ['Northstar Studio', 'Northstar'],
  competitorNames: ['Brightline Agency', 'Cobalt Works'],
};

test('highlightResponse marks brand, competitor and URL segments', () => {
  const segments = highlightResponse(
    '1. **Brightline Agency** — a strong option.\n2. **Northstar Studio** — see https://northstarstudio.co/work.',
    OPTIONS,
  );

  assert.deepEqual(segments, [
    { kind: 'plain', text: '1. **' },
    { kind: 'competitor', text: 'Brightline Agency' },
    { kind: 'plain', text: '** — a strong option.\n2. **' },
    { kind: 'brand', text: 'Northstar Studio' },
    { kind: 'plain', text: '** — see ' },
    { kind: 'url', text: 'https://northstarstudio.co/work' },
    { kind: 'plain', text: '.' },
  ]);

  // Reassembling segments always reproduces the original response.
  assert.equal(segments.map((segment) => segment.text).join(''), '1. **Brightline Agency** — a strong option.\n2. **Northstar Studio** — see https://northstarstudio.co/work.');
});

test('highlightResponse respects word boundaries and prefers longer names', () => {
  const input =
    'NorthstarX is different from Northstar Studio and CobaltWorkshop; Cobalt Works is tracked.';
  const segments = highlightResponse(input, OPTIONS);

  assert.deepEqual(
    segments.filter((segment) => segment.kind !== 'plain'),
    [
      { kind: 'brand', text: 'Northstar Studio' },
      { kind: 'competitor', text: 'Cobalt Works' },
    ],
  );
  assert.equal(segments.map((segment) => segment.text).join(''), input);
});

test('highlightResponse handles responses without names or URLs', () => {
  assert.deepEqual(highlightResponse('', OPTIONS), []);
  assert.deepEqual(highlightResponse('Nothing to highlight here.', { brandNames: [], competitorNames: [] }), [
    { kind: 'plain', text: 'Nothing to highlight here.' },
  ]);
});

test('classifyCitationUrl flags brand and competitor URLs', () => {
  assert.equal(classifyCitationUrl('https://northstarstudio.co/case-studies/atlas', OPTIONS), 'brand');
  assert.equal(classifyCitationUrl('https://www.brightlineagency.com/work', OPTIONS), 'competitor');
  assert.equal(classifyCitationUrl('https://clutch.co/agencies/web-design', OPTIONS), 'url');
});
