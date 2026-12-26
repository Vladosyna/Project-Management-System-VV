// R53 (SOP-DEL-04 §3 step 6) — examples in calendar days, installation planned for 28 Dec. Boundaries: 15 days before →
// none; 14 → the first check; 8 → still the first; 7 → the second; the day itself → the second; after it → none (R4).
import { describe, expect, it } from 'vitest';
import { readinessCheckDue } from '../readiness-check.ts';
import { readinessCheckRule } from '../readiness-check.config.ts';

const examples: [today: string, reached: string[], check: 14 | 7 | null][] = [
  ['2026-12-13', [], null],
  ['2026-12-14', [], 14],
  ['2026-12-20', ['card_complete'], 14],
  ['2026-12-21', [], 7],
  ['2026-12-28', [], 7],
  ['2026-12-29', [], null],
  ['2026-12-21', ['readiness_confirmed'], null],
  ['2026-12-21', ['installed'], null],
];

describe(readinessCheckRule.cite, () => {
  it.each(examples)('on %s, reached %j → %s', (today, reached, check) => {
    expect(readinessCheckDue({ plannedInstallationDate: '2026-12-28', today, reached })).toBe(check);
  });
  it('no planned date → none', () => {
    expect(readinessCheckDue({ plannedInstallationDate: null, today: '2026-12-21', reached: [] })).toBeNull();
  });
});
