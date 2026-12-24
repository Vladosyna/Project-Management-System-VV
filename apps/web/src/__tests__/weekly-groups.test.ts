import { expect, it } from 'vitest';
import { groupWeek } from '../weekly-groups.ts';

const step = (doneOn: string) => ({ step: 'installed', doneOn, recordedOn: '2026-12-10' });
const store = (n: number, steps: ReturnType<typeof step>[], to?: string) => ({
  siteId: `s${String(n)}`,
  projectId: `CLIENTA-ES-MAD-00${String(n)}`,
  name: `Store ${String(n)}`,
  steps,
  dates: to ? [{ from: null, to, changedOn: '2026-12-09' }] : [],
});

it('puts stores with the same changes on one line, the largest group first', () => {
  const groups = groupWeek([
    store(1, [step('2026-12-08')], '2026-12-08'),
    store(2, [step('2026-12-08')]),
    store(3, [step('2026-12-08')]),
  ]);
  expect(groups.map((g) => g.stores.map((s) => s.siteId))).toEqual([['s2', 's3'], ['s1']]);
});

it('keeps stores apart when a day differs', () => {
  expect(groupWeek([store(1, [step('2026-12-08')]), store(2, [step('2026-12-09')])])).toHaveLength(2);
});
