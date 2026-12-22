// R4 (domain/rules.md, P2) — "Site late against plan", while something can still be done: the planned installation day has
// passed and the installation is not recorded. R16 (no news 48 h after the installation day) is answered by the same action.
export const lateInstallationRule = {
  cite: 'R4 (domain/rules.md)',
  /** Working days after the planned day (the store country's calendar): on the first of them the PM is asked. */
  workingDaysAfter: 1,
  /** Recorded: not late any more. */
  clearedBy: 'installed',
  level: 'P2',
} as const;
