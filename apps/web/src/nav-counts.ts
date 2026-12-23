// Interface update (D-69): the menu says what waits, so nobody opens a screen to find out: my late actions, what waits
// under Decisions (AI proposals and records to confirm), open cases. Read again on every change of screen; a number that cannot be read is left out.
import { useEffect, useState } from 'react';
import { loadActions, loadAiProposals, loadCases, loadConfirmations } from './api.ts';
import { loadPart } from './load-part.ts';
import { grouped } from './pages/proposals.tsx';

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
      loadPart(loadConfirmations(), []),
    ]).then(([actions, proposals, cases, records]) => {
      if (!current) return;
      setCounts({
        late: actions.value.filter((a) => a.overdue).length,
        proposals: (proposals.value?.length ?? 0) + grouped(records.value ?? []).length,
        cases: cases.value.filter((c) => c.status !== 'closed').length,
      });
    });
    return () => {
      current = false;
    };
  }, [path]);
  return counts;
}
