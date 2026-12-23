// Issue 295 follow-up (Vlad, 21 Dec): many suggested form answers of one store show as one line with their number.
import { describe, expect, it } from 'vitest';
import { grouped, groupedDecided } from '../confirmation-lines.ts';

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
