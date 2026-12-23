// R41 (domain/rules.md §41, D-62) — evaluator; its level is in ./po-overrun.config.ts. Decides; never throws.
// Amounts in the PO's currency only: an amount in another currency is not compared (no FX guess).

const cents = (v: string) => Math.round(Number(v) * 100);

export function poOverrun(input: {
  readonly poAmount: string;
  readonly currency: string;
  readonly stores: readonly {
    readonly calculated: { readonly amount: string; readonly currency: string } | null;
    readonly quotations: readonly {
      readonly number: string;
      readonly total: string;
      readonly currency: string;
      /** It also covers stores outside the PO: its total says nothing about this PO. */
      readonly wider?: boolean;
    }[];
  }[];
}): { calculated: string | null; quoted: string | null; over: boolean } {
  const po = cents(input.poAmount);
  const calc = input.stores.every((s) => s.calculated?.currency === input.currency)
    ? input.stores.reduce((a, s) => a + cents(s.calculated?.amount ?? '0'), 0)
    : null;
  // A quotation covering several stores is counted once.
  const quotes = new Map(input.stores.flatMap((s) => s.quotations.map((q) => [q.number, q] as const)));
  const quoted =
    quotes.size > 0 && [...quotes.values()].every((q) => q.currency === input.currency && !q.wider)
      ? [...quotes.values()].reduce((a, q) => a + cents(q.total), 0)
      : null;
  const fmt = (c: number | null) => (c === null ? null : (c / 100).toFixed(2));
  return {
    calculated: fmt(calc),
    quoted: fmt(quoted),
    over: (calc !== null && calc > po) || (quoted !== null && quoted > po),
  };
}
