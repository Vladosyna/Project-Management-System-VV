// R57 (domain/rules.md; SOP-DEL-03 §3: "Notify security and the facility manager in advance — who is coming, where, when";
// communication norms §2; 1 Jan) — a reminder the PM closes once the store is told. The SOP names no number of days. The
// evaluator reads only this config.
export const visitNoticeRule = {
  cite: 'R57 (SOP-DEL-03 §3)',
  sopVersion: '2.1',
  /** Working days of the store's country before the planned installation from which the notice is asked for. */
  days: 3,
  endsAt: 'installed',
  /** domain/rules.md level; sets the due date of the alert action (D-38). */
  level: 'P1',
} as const;
