// R45 (I6, D-58) — "Role in a client system expires": from 7 days before the end of a role one of us holds in a client's
// system, its holder renews it or it is recorded as given back; a role of somebody who left is given back at once.
// The evaluator reads only this config.
export const accessExpiryRule = {
  cite: 'D-58 I6 (access register)',
  /** Calendar days before the expiry. */
  days: 7,
  level: 'P1',
} as const;
