// Interface update (D-69): the menu says what waits, so nobody opens a screen to find out: my late actions, what waits
// under Decisions (AI proposals and records to confirm), open cases. Read again on every change of screen; a number that cannot be read is left out.
import { useEffect, useState } from 'react';
import { loadActions, loadAiProposals, loadCases, loadConfirmations } from './api.ts';
import { grouped } from './confirmation-lines.ts';
import { loadPart } from './load-part.ts';

export interface NavCounts {
  readonly late: number;
  readonly proposals: number;
  readonly cases: number;
}

/** A screen where something was decided asks for the numbers again, so the menu never differs from its title. */
const CHANGED = 'ocs:nav-counts';
export const refreshNavCounts = () => window.dispatchEvent(new Event(CHANGED));

export function useNavCounts(path: string): NavCounts {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const again = () => {
      setVersion((n) => n + 1);
    };
    window.addEventListener(CHANGED, again);
    return () => {
      window.removeEventListener(CHANGED, again);
    };
  }, []);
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
        proposals: (proposals.value?.length ?? 0) + grouped(records.value).length,
        cases: cases.value.filter((c) => c.status !== 'closed').length,
      });
    });
    return () => {
      current = false;
    };
  }, [path, version]);
  return counts;
}
