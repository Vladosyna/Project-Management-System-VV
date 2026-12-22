// R43 (domain/rules.md; D-37 decision 5, market-input-in-ocs.md §3: "From D−2 a change to a readiness item reopens the
// go/no-go"). The code reads only this config.
export const formRecheckRule = {
  cite: 'R43 (domain/rules.md), D-37 decision 5',
  /** Working days before the planned installation from which a change takes the go/no-go back; until then P1, then P0. */
  reopenDays: 2,
  /** The step taken back, and the one after which nothing is. */
  reopens: 'go_no_go',
  endsAt: 'installed',
} as const;
