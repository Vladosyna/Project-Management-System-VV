// Issue 295 follow-up (Vlad, 21 Dec): many suggested answers of one form show as one line with their number;
// a store with two forms has two lines (24 Dec).
import { describe, expect, it } from 'vitest';
import { grouped, groupedDecided } from '../confirmation-lines.ts';

const row = (kind: string, id: string, siteId: string | null, label = id) => ({
  kind,
  id,
  clientId: 'c1',
  siteId,
  label,
});

describe('grouped', () => {
  it('keeps each confirmable record and folds form answers per form', () => {
    const out = grouped([
      row('formAnswer', 'a1', 's1', 'form1'),
      row('commercial', 'p1', 's1'),
      row('formAnswer', 'a2', 's1', 'form1'),
      row('formAnswer', 'a3', 's1', 'form2'),
    ]);
    expect(out.map((g) => [g.r.id, g.ids])).toEqual([
      ['a1', ['a1', 'a2']],
      ['p1', ['p1']],
      ['a3', ['a3']],
    ]);
  });
});

it('accepted answers of one store, person and day are one decided line; a rejected one keeps its own', () => {
  const row = (id: string, more: object, decided: object = {}) => ({
    kind: 'formAnswer',
    clientId: 'c1',
    siteId: 's1',
    id,
    label: id,
    ...more,
    decided: {
      decision: 'accepted' as const,
      by: 'p1',
      at: '2027-01-10T09:00:00Z',
      reason: null,
      ...decided,
    },
  });
  const lines = groupedDecided([
    row('a', {}),
    row('b', {}),
    row('c', { siteId: 's2' }),
    row('d', {}, { at: '2027-01-09T09:00:00Z' }),
    row('e', {}, { decision: 'rejected', reason: 'Old' }),
    row('f', { kind: 'commercial' }),
    row('g', { kind: 'commercial' }),
  ]);
  expect(lines.map(({ r, n }) => [r.id, n])).toEqual([
    ['a', 2],
    ['c', 1],
    ['d', 1],
    ['e', 1],
    ['f', 1],
    ['g', 1],
  ]);
});
