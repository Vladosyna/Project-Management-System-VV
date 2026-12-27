// R54 (SOP-DEL-04 §3 step 4) — examples: the card came back on Thu 3 Dec 2026 (GB calendar). Fri = 1 working day → none;
// the weekend does not count; Mon 7 Dec = 2 → due. Checked or installed → none; never received → none.
import { describe, expect, it } from 'vitest';
import { cardCheckRule } from '../card-check.config.ts';
import { cardCheckDue } from '../card-check.ts';

const received = { step: 'card_received', doneOn: '2026-12-03' };
const examples: [today: string, steps: { step: string; doneOn: string }[], due: string | null][] = [
  ['2026-12-04', [received], null],
  ['2026-12-06', [received], null],
  ['2026-12-07', [received], '2026-12-03'],
  ['2026-12-07', [received, { step: 'card_complete', doneOn: '2026-12-04' }], null],
  ['2026-12-07', [received, { step: 'installed', doneOn: '2026-12-04' }], null],
  ['2026-12-07', [{ step: 'card_requested', doneOn: '2026-11-20' }], null],
];

describe(cardCheckRule.cite, () => {
  it.each(examples)('on %s, steps %j → %s', (today, steps, due) => {
    expect(cardCheckDue({ steps, today, countryCode: 'GB' })).toBe(due);
  });
});
