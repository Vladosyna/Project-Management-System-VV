// Issue 295 follow-up (Vlad, 21 Dec): many suggested form answers of one store show as one line with their number.
import { describe, expect, it } from 'vitest';
import { grouped } from '../pages/proposals.tsx';

const row = (kind: string, id: string, siteId: string | null) => ({
  kind,
  id,
  clientId: 'c1',
  siteId,
  label: id,
});

describe('grouped', () => {
  it('keeps each confirmable record and folds form answers per store', () => {
    const out = grouped([
      row('formAnswer', 'a1', 's1'),
      row('commercial', 'p1', 's1'),
      row('formAnswer', 'a2', 's1'),
      row('formAnswer', 'a3', 's2'),
    ]);
    expect(out.map((g) => [g.r.id, g.n])).toEqual([
      ['a1', 2],
      ['p1', 1],
      ['a3', 1],
    ]);
  });
});
