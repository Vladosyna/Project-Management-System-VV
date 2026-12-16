// D-44 (3), D-62 — a batch client PO split over the stores it covers, in proportion to our amount per store
// (Vlad, 16 Dec: "split the PO by our quotation"). Weight of a store: the total of a sent quotation that covers that
// store alone, else its calculated amount (the same per-store figure our quotation uses), in the PO's currency only.
// One store without a weight → the PO is not split (no guess). Cents are exact: the rest goes to the largest share.

export interface SplitStore {
  readonly siteId: string;
  readonly calculated: { readonly amount: string; readonly currency: string } | null;
  readonly quotations: readonly {
    readonly number: string;
    readonly total: string;
    readonly currency: string;
  }[];
}

const cents = (v: string) => BigInt(Math.round(Number(v) * 100));

export function splitPo(input: {
  readonly eurCents: bigint;
  readonly currency: string;
  readonly stores: readonly SplitStore[];
}): Map<string, bigint> | null {
  const uses = new Map<string, number>();
  for (const s of input.stores)
    for (const q of s.quotations) uses.set(q.number, (uses.get(q.number) ?? 0) + 1);
  const weights = input.stores.map((s) => {
    const own = s.quotations.find((q) => uses.get(q.number) === 1 && q.currency === input.currency);
    if (own) return cents(own.total);
    if (s.calculated?.currency === input.currency) return cents(s.calculated.amount);
    return null;
  });
  if (weights.some((w) => w === null)) return null;
  const ws = weights as bigint[];
  const total = ws.reduce((a, w) => a + w, 0n);
  if (total <= 0n) return null;
  const shares = ws.map((w) => (input.eurCents * w) / total);
  let largest = 0;
  ws.forEach((w, i) => {
    if (w > (ws[largest] ?? 0n)) largest = i;
  });
  shares[largest] = (shares[largest] ?? 0n) + input.eurCents - shares.reduce((a, s) => a + s, 0n);
  return new Map(input.stores.map((s, i) => [s.siteId, shares[i] ?? 0n]));
}
