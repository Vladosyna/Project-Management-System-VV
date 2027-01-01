// R56 (SOP-DEL-03 §5.1) — examples (GB calendar): installed on Fri 8 Jan 2027. The same day and the weekend → none; Mon
// 11 Jan → due. A record → none. Installed before the rule (31 Dec 2026) → none, on its first day → due. Not installed → none.
import { describe, expect, it } from 'vitest';
import { visitRecordRule } from '../visit-record.config.ts';
import { visitRecordMissing } from '../visit-record.ts';

const examples: [installed: string | null, today: string, recorded: boolean, missing: string | null][] = [
  ['2027-01-08', '2027-01-08', false, null],
  ['2027-01-08', '2027-01-10', false, null],
  ['2027-01-08', '2027-01-11', false, '2027-01-08'],
  ['2027-01-08', '2027-01-11', true, null],
  ['2026-12-31', '2027-01-11', false, null],
  ['2027-01-01', '2027-01-11', false, '2027-01-01'],
  [null, '2027-01-11', false, null],
];

describe(visitRecordRule.cite, () => {
  it.each(examples)('installed %s, on %s, recorded %s → %s', (installed, today, recorded, missing) => {
    const steps = installed === null ? [] : [{ step: 'installed', doneOn: installed }];
    expect(visitRecordMissing({ steps, recorded, today, countryCode: 'GB' })).toBe(missing);
  });
});
