// D-70 — what a checklist answer settles.
import { expect, it } from 'vitest';
import { checklistState, ChecklistValue } from '../checklist.ts';

const on = '2026-12-10';
it.each([
  ['no answer', undefined, false, 'open'],
  ['not done', { done: false }, false, 'open'],
  ['done, no evidence', { done: true }, false, 'open'],
  ['done with a photo', { done: true }, true, 'in_place'],
  ['done with words', { done: true, evidence: 'E-mail of 3 Dec' }, false, 'in_place'],
  ['later, does not block', { done: false, later: { on, blocks: false } }, false, 'later'],
  ['later, blocks', { done: false, later: { on, blocks: true } }, false, 'blocking'],
  [
    'later, the PM has not agreed',
    { done: false, later: { on, blocks: false, agreed: false } },
    false,
    'blocking',
  ],
  ['does not apply', { done: false, notApplicable: 'Street store, no mall' }, false, 'not_applicable'],
])('%s', (_n, value, hasFile, state) => {
  expect(checklistState(value, hasFile)).toBe(state);
});

it('one answer at a time; later needs a date, not applicable a reason', () => {
  for (const v of [
    { done: true, later: { on, blocks: false } },
    { done: false, later: { on, blocks: false }, notApplicable: 'x' },
    { done: false, later: { blocks: false } },
    { done: false, notApplicable: ' ' },
  ])
    expect(ChecklistValue.safeParse(v).success).toBe(false);
});
