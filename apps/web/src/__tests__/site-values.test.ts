// R49 (D-85): the values of one fact, each once, with every source that states it.
import { expect, it } from 'vitest';
import type { StoreFact } from '../api.ts';
import { choicesOf, typesOf } from '../pages/site-values.tsx';

const said = (id: string, value: string, settledAt: string | null = null) => ({
  ...{ id, value, sourceKind: 'file' as const, sourceRef: id, statedOn: '2026-12-02' },
  ...{ sensors: null, byAgent: false, settledValue: settledAt && value, settledAt },
});
const fact = (used: string | null, statements: StoreFact['statements']): StoreFact => ({
  ...{ fact: 'sensor_count', state: 'confirm', used, statements },
});

it('shows the value in use first, then the others, each once', () => {
  const f = fact('4', [said('a', '5'), said('b', '5'), said('c', '3'), said('d', '4')]);
  expect(choicesOf(f).map((c) => [c.value, c.sources.map((s) => s.id)])).toEqual([
    ['4', ['d']],
    ['5', ['a', 'b']],
    ['3', ['c']],
  ]);
});

it('leaves settled statements out, and a value OCS does not have', () => {
  const f = fact(null, [said('a', '5'), said('old', '9', '2026-12-01T10:00:00Z')]);
  expect(choicesOf(f).map((c) => c.value)).toEqual(['5']);
});

it('D-103: takes the types when the sources that name them agree, never one of two', () => {
  const white = [{ type: 'G6-W', count: 5 }];
  const black = [{ type: 'G6-B', count: 5 }];
  expect(typesOf([{ sensors: null }, { sensors: white }, { sensors: [...white] }])).toEqual(white);
  expect(typesOf([{ sensors: white }, { sensors: black }])).toBeNull();
  expect(typesOf([{ sensors: null }])).toBeNull();
});
