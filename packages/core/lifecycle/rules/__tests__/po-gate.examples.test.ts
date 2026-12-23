// R48, D-84 — examples.
import { expect, it } from 'vitest';
import { checkPoGate, isPoGate, typedStepCounts } from '../po-gate.ts';

const run = (more: Partial<Parameters<typeof checkPoGate>[0]>) => () =>
  checkPoGate({
    poConfirmed: false,
    reason: 'PO number follows',
    roles: ['director'],
    isAgent: false,
    ...more,
  });

it('a confirmed PO needs no reason; without it a director gives one', () => {
  expect(run({ poConfirmed: true, reason: null, roles: ['pm'] })()).toBeNull();
  expect(run({ reason: null })).toThrow('give a reason');
  expect(run({})()).toBe('Closed without a confirmed PO. Reason: PO number follows');
});

it('not a PM, not Sales, and not an AI agent acting for a director', () => {
  for (const more of [{ roles: ['pm'] }, { roles: ['sales'] }, { isAgent: true }])
    expect(run(more)).toThrow('only a director');
});

it('a step typed on the PO gate counts only when a director closed it; other gates are as before', () => {
  expect(['po', 'client_po', 'dpia'].map(isPoGate)).toEqual([true, true, false]);
  expect(typedStepCounts('po', null)).toBe(false);
  expect(typedStepCounts('po', 'Closed without a confirmed PO. Reason: x')).toBe(true);
  expect(typedStepCounts('g1', null)).toBe(true);
});
