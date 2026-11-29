// R8 (domain/rules.md §8, P1; D-44 (4), Vlad on #161) — "Installation date not agreed": 20 working days before the
// planned installation (the project country's calendar, as R32), the date is still not agreed with the market → alert
// the PM. A new planned date clears the agreement (lifecycle.installation.plan). Missing PO and other gaps alert under
// their own rules. The evaluator reads only this config.
export const agreedDateRule = {
  cite: 'R8 (domain/rules.md §8, D-44 (4))',
  sopVersion: '1.0',
  /** Working days before the planned installation from which the date must be agreed. */
  days: 20,
  /** Once installed, the rule no longer applies. */
  alertEndsAt: 'installed',
  /** domain/rules.md level; sets the due date of the alert action (D-38). */
  level: 'P1',
} as const;
