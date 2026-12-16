// D-44 (3), D-62 — a client PO over the stores it covers, by our quotation (Vlad, 16 Dec):
// - Weight of a store: a sent quotation for that store alone; a store under a quotation shared with other stores
//   weighs its calculated amount (the per-store figure the quotation is built from). PO currency only.
// - A store without a sent quotation (or without an amount under a shared one) gets no share and is reported; the PO
//   is split over the others. With no store weighted, the PO stays on the store it was entered on.
// - Our quotations for the PO's stores (each counted once) are compared with the PO amount: a difference is reported.
// Cents are exact: the rest goes to the largest share.

export interface SplitStore {
  readonly siteId: string;
  readonly calculated: { readonly amount: string; readonly currency: string } | null;
  readonly quotations: readonly {
    readonly number: string;
    readonly total: string;
    readonly currency: string;
  }[];
}

export interface PoSplit {
  /** EUR cents per store; empty when no store has a weight. */
  readonly shares: Map<string, bigint>;
  /** Stores without our quotation amount in the PO currency. */
  readonly noQuote: readonly string[];
  /** Sum of our quotations in the PO currency when it differs from the PO amount; null when equal or none. */
  readonly quoted: string | null;
}

const cents = (v: string) => BigInt(Math.round(Number(v) * 100));
const fmt = (c: bigint) => {
  const s = c.toString().padStart(3, '0');
  return `${s.slice(0, -2)}.${s.slice(-2)}`;
};

export function splitPo(input: {
  readonly eurCents: bigint;
  readonly amount: string;
  readonly currency: string;
  readonly stores: readonly SplitStore[];
}): PoSplit {
  const inCurrency = (s: SplitStore) => s.quotations.filter((q) => q.currency === input.currency);
  const uses = new Map<string, number>();
  for (const s of input.stores)
    for (const q of inCurrency(s)) uses.set(q.number, (uses.get(q.number) ?? 0) + 1);
  const weights = input.stores.map((s) => {
    const qs = inCurrency(s);
    const own = qs.find((q) => uses.get(q.number) === 1);
    if (own) return cents(own.total);
    if (qs.length > 0 && s.calculated?.currency === input.currency) return cents(s.calculated.amount);
    return null;
  });
  const noQuote = input.stores.filter((_, i) => weights[i] === null).map((s) => s.siteId);

  const quotes = new Map(input.stores.flatMap((s) => inCurrency(s).map((q) => [q.number, q.total] as const)));
  const quotedCents = [...quotes.values()].reduce((a, t) => a + cents(t), 0n);
  const quoted = quotes.size > 0 && quotedCents !== cents(input.amount) ? fmt(quotedCents) : null;

  const total = weights.reduce<bigint>((a, w) => a + (w ?? 0n), 0n);
  const shares = new Map<string, bigint>();
  if (total <= 0n) return { shares, noQuote, quoted };
  let largest = -1;
  input.stores.forEach((s, i) => {
    const w = weights[i];
    if (w === null || w === undefined) return;
    shares.set(s.siteId, (input.eurCents * w) / total);
    if (largest < 0 || w > (weights[largest] ?? 0n)) largest = i;
  });
  const rest = input.eurCents - [...shares.values()].reduce((a, c) => a + c, 0n);
  const key = input.stores[largest]?.siteId ?? '';
  shares.set(key, (shares.get(key) ?? 0n) + rest);
  return { shares, noQuote, quoted };
}
