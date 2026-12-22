// Interface update (D-69): the menu says what waits, so nobody opens a screen to find out: my late actions, AI proposals
// to decide, open cases. Read again on every change of screen; a number that cannot be read is left out.
import { useEffect, useState } from 'react';
import { loadActions, loadAiProposals, loadCases } from './api.ts';
import { loadPart } from './load-part.ts';

export interface NavCounts {
  readonly late: number;
  readonly proposals: number;
  readonly cases: number;
}

export function useNavCounts(path: string): NavCounts {
  const [counts, setCounts] = useState<NavCounts>({ late: 0, proposals: 0, cases: 0 });
  useEffect(() => {
    let current = true;
    void Promise.all([
      loadPart(loadActions(true), []),
      loadPart(loadAiProposals(), null),
      loadPart(loadCases(), []),
    ]).then(([actions, proposals, cases]) => {
      if (!current) return;
      setCounts({
        late: actions.value.filter((a) => a.overdue).length,
        proposals: proposals.value?.length ?? 0,
        cases: cases.value.filter((c) => c.status !== 'closed').length,
      });
    });
    return () => {
      current = false;
    };
  }, [path]);
  return counts;
}
