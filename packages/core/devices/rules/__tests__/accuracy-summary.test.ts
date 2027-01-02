// D-108 — examples with invented counts.
import { expect, it } from 'vitest';
import { accuracyPercent } from '../accuracy.ts';
import { accuracySummary, type Tested } from '../accuracy-summary.ts';

const test = (place: string, day: number, systemCount: number, manualCount: number): Tested => ({
  ...{ place, systemCount, manualCount, sn: null, level: 'L2', metric: 'traffic' },
  windowTo: new Date(Date.UTC(2026, 11, day)),
});

it('classes: who was put in the right class, of everyone the person counted', () => {
  const classes = [
    { name: 'male', system: 45, manual: 48 },
    { name: 'female', system: 54, manual: 52 },
  ];
  expect(accuracyPercent({ systemCount: 99, manualCount: 100, classes })).toBe(97);
});
it('sums the last test of each point, and names a point below the limit though the average is fine', () => {
  const tests = [
    test('Door 1', 1, 10, 20),
    test('Door 1', 2, 20, 20),
    test('door 2', 2, 20, 19),
    test('Gate', 2, 300, 301),
  ];
  const s = accuracySummary(tests, () => 95);
  expect(s.totals).toEqual([
    {
      ...{ level: 'L2', metric: 'traffic', points: 3, systemCount: 340, manualCount: 340 },
      ...{ percent: 100, minPercent: 95, verdict: 'passed' },
    },
  ]);
  expect(s.retest).toEqual([{ place: 'door 2', metric: 'traffic', percent: 94.7 }]);
});
