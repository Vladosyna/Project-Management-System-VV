// R55 (SOP-DEL-04 §3 step 7) — examples: readiness confirmed, the go/no-go not recorded. Two working days before → none;
// one, or the day itself → due; the day after → none (R4). Readiness missing or without proof → none (R9 asks).
import { describe, expect, it } from 'vitest';
import { goNoGoDueRule } from '../go-no-go-due.config.ts';
import { goNoGoDue } from '../go-no-go-due.ts';

const ready = ['readiness_confirmed'];
const examples: [days: number | null, reached: string[], readinessAtRisk: boolean, due: boolean][] = [
  [2, ready, false, false],
  [1, ready, false, true],
  [0, ready, false, true],
  [-1, ready, false, false],
  [null, ready, false, false],
  [1, [], true, false],
  [1, ready, true, false],
  [1, [...ready, 'go_no_go'], false, false],
  [1, [...ready, 'installed'], false, false],
];

describe(goNoGoDueRule.cite, () => {
  it.each(examples)('%s working days, reached %j, at risk %s → %s', (days, reached, readinessAtRisk, due) => {
    expect(goNoGoDue({ workingDaysToInstallation: days, reached, readinessAtRisk })).toBe(due);
  });
});
