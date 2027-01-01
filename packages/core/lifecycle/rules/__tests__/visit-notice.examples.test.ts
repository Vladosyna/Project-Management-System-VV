// R57 (SOP-DEL-03 §3) — examples: four working days before the installation → not yet; from three to the day itself → tell
// the store; the day after, without a date, or once installed → nothing.
import { describe, expect, it } from 'vitest';
import { visitNoticeRule } from '../visit-notice.config.ts';
import { visitNoticeDue } from '../visit-notice.ts';

const examples: [days: number | null, reached: string[], due: boolean][] = [
  [4, [], false],
  [3, [], true],
  [3, ['readiness_confirmed', 'go_no_go'], true],
  [0, [], true],
  [-1, [], false],
  [null, [], false],
  [1, ['installed'], false],
];

describe(visitNoticeRule.cite, () => {
  it.each(examples)('%s working days, reached %j → %s', (workingDaysToInstallation, reached, due) => {
    expect(visitNoticeDue({ workingDaysToInstallation, reached })).toBe(due);
  });
});
