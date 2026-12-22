// R34, R35, R38, R39 (domain/rules.md; D-37, market-input-in-ocs.md §6) — what the market still owes on a store's form.
// Reminders for the PM, never a message to the market. Working days are those of the store's country. The code reads
// only this config.
export const formRemindersRule = {
  cite: 'R34, R35, R38, R39 (domain/rules.md), D-37',
  /** R34: working days after sending with no answer. Sent = the form is open and the market has a working link. */
  notStartedDays: 3,
  /** R35: working days before the planned installation from which the required answers must be there. */
  incompleteDays: 20,
  /** R35 counts answers due by then: readiness items due later have R31, acceptance items come after installation. */
  incompleteDue: 'd_minus_20',
  /** R39: working days after a return. */
  notCorrectedDays: 2,
  /** Once installed, R34, R35 and R39 no longer apply; a promise (R38) still does. */
  endsAt: 'installed',
} as const;
