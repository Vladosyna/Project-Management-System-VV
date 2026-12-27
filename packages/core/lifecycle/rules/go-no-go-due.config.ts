// R55 (domain/rules.md; SOP-DEL-04 §3 step 7: "Go / no-go the working day before"; Vlad 27 Dec) — readiness is confirmed
// and the decision is not recorded. Without readiness R9 already asks. A reminder, not a block. The evaluator reads only
// this config.
export const goNoGoDueRule = {
  cite: 'R55 (SOP-DEL-04 §3 step 7)',
  sopVersion: '1.0',
  /** Working days before the planned installation from which the decision is due. */
  days: 1,
  needs: 'readiness_confirmed',
  /** Decided, or installed. */
  endsAt: ['go_no_go', 'installed'],
  /** domain/rules.md level; sets the due date of the alert action (D-38). */
  level: 'P0',
} as const;
