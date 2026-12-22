// I2 (D-58) — examples.
import { expect, it } from 'vitest';
import { quotePlanGap, type QuotePlanInput } from '../quote-plan.ts';

const gap = (i: Partial<QuotePlanInput>) =>
  quotePlanGap({
    quoted: true,
    visited: false,
    planned: true,
    status: 'open',
    marketQuoted: true,
    ...i,
  });

it('quoted and planned agree; quoted without a date does not', () => {
  expect(gap({})).toBeNull();
  expect(gap({ planned: false })).toBe('quoted_not_planned');
});
it('a quoted store on hold or closed is named, with or without a date', () => {
  expect(gap({ status: 'on_hold' })).toBe('quoted_not_open');
  expect(gap({ status: 'closed', planned: false })).toBe('quoted_not_open');
});
it('planned without a quote counts only once the market has a quote', () => {
  expect(gap({ quoted: false })).toBe('planned_not_quoted');
  expect(gap({ quoted: false, marketQuoted: false })).toBeNull();
  expect(gap({ quoted: false, status: 'on_hold' })).toBeNull();
});
it('a visited store is not compared with the plan any more', () => {
  expect(gap({ planned: false, visited: true })).toBeNull();
});
