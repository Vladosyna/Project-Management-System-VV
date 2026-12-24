// R49 (D-85): when a value of a store is "to confirm".
import { expect, it } from 'vitest';
import { factState } from '../store-facts.ts';

const open = (value: string) => ({ value, settledValue: null, usedValue: null, settledAt: null });
const settled = (value: string, usedValue: string | null, day = 1) => ({
  ...{ value, settledValue: value, usedValue, settledAt: new Date(Date.UTC(2026, 11, day)) },
});

it('a source that states another value puts it in doubt; the same value does not', () => {
  expect(factState('4', [])).toBe('agreed');
  expect(factState('4', [open('4')])).toBe('agreed');
  expect(factState('4', [open('4'), open('5')])).toBe('confirm');
  expect(factState(null, [open('5')])).toBe('confirm');
});

it('settled on another value, OCS has to be changed; then it agrees, whatever comes later', () => {
  expect(factState('4', [settled('4', '4')])).toBe('agreed');
  expect(factState('4', [settled('5', '4')])).toBe('change');
  expect(factState('5', [settled('5', '4')])).toBe('agreed');
  expect(factState('6', [settled('5', '4')])).toBe('agreed');
  expect(factState('4', [settled('4', '4', 9), settled('5', '4', 2)])).toBe('agreed');
  expect(factState('5', [settled('5', '4'), open('6')])).toBe('confirm');
});
