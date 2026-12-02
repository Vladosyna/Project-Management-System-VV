// E12 AC7 (P-07; D-56 (1), Vlad 30 Nov) — "Supplier invoice check: the invoice in EUR may be at most this many percent
// above the CEO-approved quote in EUR". Reads only this config.
export const invoiceToleranceRule = {
  cite: 'E12 AC7 (P-07, D-56 (1))',
  /** Exactly this much above the approved quote still passes; more is refused with the amounts, for a dispute. */
  tolerancePercent: 10,
} as const;
