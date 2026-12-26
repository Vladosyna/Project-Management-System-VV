// R53 (domain/rules.md; SOP-DEL-04 §3 step 6: "Readiness checks with the client against the pack's readiness checklist,
// confirmed by the client in writing — 14 and 7 days before installation"; Vlad 26 Dec) — the PM is asked to do each
// check. A reminder, not a block; nothing goes to the client. The evaluator reads only this config.
export const readinessCheckRule = {
  cite: 'R53 (SOP-DEL-04 §3 step 6)',
  sopVersion: '1.0',
  /** Calendar days before the planned installation, the earliest check first. */
  days: [14, 7],
  /** Confirmed in writing, or installed: no check is left. */
  endsAt: ['readiness_confirmed', 'installed'],
  /** domain/rules.md level; sets the due date of the alert action (D-38). */
  level: 'P1',
} as const;
