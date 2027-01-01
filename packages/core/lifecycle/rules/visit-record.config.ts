// R56 (domain/rules.md; SOP-DEL-03: "Every visit leaves a record the same day", §5.1; Vlad 1 Jan 2027) — the store is
// installed and its installation visit has no record. Only installations: OCS knows no plan of the other visits. A
// reminder, not a block. The evaluator reads only this config.
export const visitRecordRule = {
  cite: 'R56 (SOP-DEL-03 §5.1)',
  sopVersion: '2.1',
  /** Working days after the installation (the store country's calendar): on the first of them the PM is asked. */
  workingDaysAfter: 1,
  /** Installations before the rule are left alone. */
  installedFrom: '2027-01-01',
  startedBy: 'installed',
  /** visit.type that answers it. */
  visitType: 'installation',
  /** domain/rules.md level; sets the due date of the alert action (D-38). */
  level: 'P1',
} as const;
