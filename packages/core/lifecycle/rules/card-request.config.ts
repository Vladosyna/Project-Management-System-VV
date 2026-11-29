// R7 (domain/rules.md R7, P1; SOP-DEL-04 — Site Information Card) — "Site Information Card missing": the card is
// still incomplete 10 calendar days after it was requested. Vlad 29 Nov, R7 option (a): the request is the base step
// card_requested; projects without it never trigger. The evaluator reads only this config.
export const cardRequestRule = {
  cite: 'R7 (domain/rules.md R7, SOP-DEL-04; Vlad 29 Nov, option (a))',
  sopVersion: '1.0',
  /** Calendar days after the request from which an incomplete card alerts. */
  days: 10,
  /** The step that starts the clock. */
  startedBy: 'card_requested',
  /** The step that clears the rule. */
  clearedBy: 'card_complete',
  /** domain/rules.md level; sets the due date of the alert action (D-38). */
  level: 'P1',
} as const;
