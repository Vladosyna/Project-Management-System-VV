// R44 (D-59, Vlad 5 Dec 2026) — "Devices short before installation": from 10 working days before a store's installation
// date, its planned items are compared with what was delivered or sent to the store and with the free stock of its
// installer. In transit counts as available. Staff only; the installer is never named to the client.
// The evaluator reads only this config.
export const stockCheckRule = {
  cite: 'D-59 (design/stock-check-and-store-plan.md §4.3)',
  /** Working days before the installation from which the check runs. */
  days: 10,
  /** Once installed, the check no longer applies. */
  alertEndsAt: 'installed',
  level: 'P1',
} as const;
