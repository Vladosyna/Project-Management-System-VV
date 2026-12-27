// R54 (domain/rules.md; SOP-DEL-04 §3 step 4: "Completeness check against the card. Gaps go back to Sales in one list,
// not one by one — PM, 2 working days"; Vlad 27 Dec) — the card came back and nobody recorded the check. A reminder, not a
// block. The evaluator reads only this config.
export const cardCheckRule = {
  cite: 'R54 (SOP-DEL-04 §3 step 4)',
  sopVersion: '1.0',
  /** Working days after the card was received, in the store's country. */
  days: 2,
  startedBy: 'card_received',
  /** Checked, or installed: nothing is left to check. */
  endsAt: ['card_complete', 'installed'],
  /** domain/rules.md level; sets the due date of the alert action (D-38). */
  level: 'P1',
} as const;
