import { describe, expect, it } from 'vitest';
import type { CaseRow } from '../api.ts';
import { openCasesOf } from '../pages/site-open-cases.tsx';

const row = (id: string, siteId: string | null, priority: string, status: string) =>
  ({ id, siteId, priority, status }) as CaseRow;

describe('open cases of a project (D-60 §5 Open items)', () => {
  it('keeps this project’s open cases, P0 first; closed and other projects left out', () => {
    const all = [
      row('a', 'S1', 'P2', 'open'),
      row('b', 'S1', 'P0', 'in_progress'),
      row('c', 'S1', 'P1', 'closed'),
      row('d', 'S2', 'P0', 'open'),
      row('e', null, 'P0', 'open'),
    ];
    expect(openCasesOf(all, 'S1').map((c) => c.id)).toEqual(['b', 'a']);
    expect(openCasesOf(undefined, 'S1')).toEqual([]);
  });
});
