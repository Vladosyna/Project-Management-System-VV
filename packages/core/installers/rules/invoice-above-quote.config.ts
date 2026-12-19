// R42 (domain/rules.md §42, D-66 (3)) — "Installer invoice above quote: a store's share of a confirmed installer
// invoice exceeds its share of the confirmed quote it settles". The evaluator reads only this config.
export const invoiceAboveQuoteRule = {
  cite: 'R42 (domain/rules.md §42, D-66)',
  /** Any amount above the quoted share counts; the D-56 tolerance applies to the whole invoice check, not here. */
  toleranceCents: 0,
  level: 'P1',
} as const;
