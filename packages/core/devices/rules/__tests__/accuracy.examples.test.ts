// I8 (D-58) — examples.
import { expect, it } from 'vitest';
import { accuracyPercent, verdict } from '../accuracy.ts';

const at = (systemCount: number, manualCount: number) => accuracyPercent({ systemCount, manualCount });

it('counts too many and too few alike', () => {
  expect(at(95, 100)).toBe(95);
  expect(at(105, 100)).toBe(95);
  expect(at(100, 100)).toBe(100);
});
it('never goes below 0 and is never rounded up', () => {
  expect(at(300, 100)).toBe(0);
  expect(at(0, 10)).toBe(0);
  expect(at(2999, 3000)).toBe(99.9);
  expect(at(57, 60)).toBe(95);
});
it('is judged by the client’s threshold only', () => {
  expect(verdict(95, 95)).toBe('passed');
  expect(verdict(94.9, 95)).toBe('failed');
  expect(verdict(50, null)).toBeNull();
});
