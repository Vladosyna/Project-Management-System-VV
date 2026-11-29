// R7 (domain/rules.md R7, SOP-DEL-04) — examples: card requested and not complete 10 calendar days later → alert to
// the PM. Boundaries: day 10 and 11 → alert; day 9 → none; no card_requested → none; card complete → none.
import { describe, expect, it } from 'vitest';
import { cardMissingAfterRequest } from '../card-request.ts';
import { cardRequestRule } from '../card-request.config.ts';

const now = new Date('2026-11-29T10:00:00Z');
const requested = (doneOn: string) => ({ step: 'card_requested', doneOn });
const examples = [
  { name: 'day 10', steps: [requested('2026-11-19')], alert: true },
  { name: 'day 11', steps: [requested('2026-11-18')], alert: true },
  { name: 'day 9', steps: [requested('2026-11-20')], alert: false },
  { name: 'no request recorded', steps: [{ step: 'card_received', doneOn: '2026-11-01' }], alert: false },
  {
    name: 'card complete',
    steps: [requested('2026-11-01'), { step: 'card_complete', doneOn: '2026-11-25' }],
    alert: false,
  },
] as const;

describe(`${cardRequestRule.cite} card missing after request`, () => {
  it.each(examples)('$name → $alert', ({ steps, alert }) => {
    expect(cardMissingAfterRequest({ steps, now })).toBe(alert);
  });
});
