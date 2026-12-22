// D-44 (3), D-62 — a client PO over the stores it covers, by our quotation (Vlad, 16 Dec):
// - Weight of a store: a sent quotation for that store alone; a store under a quotation shared with other stores
//   weighs its calculated amount (the per-store figure the quotation is built from). PO currency only.
// - A store without a sent quotation (or without an amount under a shared one) gets no share and is reported; the PO
//   is split over the others. With no store weighted, the PO is split equally (Vlad, 22 Dec: on every store).
// - Our quotations for the PO's stores (each counted once) are compared with the PO amount: a difference is reported.
// A client quotation or invoice over several stores (splitBatch, Vlad 22 Dec): by the stores' calculated amounts (a
// quotation) or our quotations (an invoice) when every store has one, else equally, so every store carries a share.
// Cents are exact: the rest goes to the largest share, the first store of an equal split.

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
  /** EUR cents per store. */
  readonly shares: Map<string, bigint>;
  /** No amounts of ours to split by: the shares are equal. */
  readonly equal: boolean;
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

interface SplitInput {
  readonly eurCents: bigint;
  readonly amount: string;
  readonly currency: string;
  readonly stores: readonly SplitStore[];
}

const calculatedOf = (s: SplitStore, currency: string) =>
  s.calculated?.currency === currency ? cents(s.calculated.amount) : null;

/** Our quotation amount of each store in the document's currency; null without one. */
function quotationWeights(input: SplitInput): (bigint | null)[] {
  const quotes = input.stores.map((s) => s.quotations.filter((q) => q.currency === input.currency));
  const uses = new Map<string, number>();
  for (const q of quotes.flat()) uses.set(q.number, (uses.get(q.number) ?? 0) + 1);
  return input.stores.map((s, i) => {
    const mine = quotes[i] ?? [];
    const own = mine.find((q) => uses.get(q.number) === 1);
    if (own) return cents(own.total);
    return mine.length > 0 ? calculatedOf(s, input.currency) : null;
  });
}

/** Cents by weight; a store with null gets no share; no weight at all: equally over all stores. */
function share(input: SplitInput, given: readonly (bigint | null)[]) {
  const equal = given.reduce<bigint>((a, w) => a + (w ?? 0n), 0n) <= 0n;
  const weights = equal ? input.stores.map(() => 1n) : given;
  const total = weights.reduce<bigint>((a, w) => a + (w ?? 0n), 0n);
  const shares = new Map<string, bigint>();
  let largest = -1;
  input.stores.forEach((s, i) => {
    const w = weights[i];
    if (w === null || w === undefined) return;
    shares.set(s.siteId, (input.eurCents * w) / total);
    if (largest < 0 || w > (weights[largest] ?? 0n)) largest = i;
  });
  const key = input.stores[largest]?.siteId;
  const rest = input.eurCents - [...shares.values()].reduce((a, c) => a + c, 0n);
  if (key !== undefined) shares.set(key, (shares.get(key) ?? 0n) + rest);
  return { shares, equal };
}

export function splitPo(input: SplitInput): PoSplit {
  const weights = quotationWeights(input);
  const noQuote = input.stores.filter((_, i) => weights[i] === null).map((s) => s.siteId);
  const quotes = new Map(
    input.stores.flatMap((s) =>
      s.quotations.filter((q) => q.currency === input.currency).map((q) => [q.number, q.total] as const),
    ),
  );
  const quotedCents = [...quotes.values()].reduce((a, t) => a + cents(t), 0n);
  const quoted = quotes.size > 0 && quotedCents !== cents(input.amount) ? fmt(quotedCents) : null;
  return { ...share(input, weights), noQuote, quoted };
}

/** A client quotation or invoice over several stores: every store gets a share. */
export function splitBatch(kind: string, input: SplitInput): PoSplit {
  const weights =
    kind === 'client_quote'
      ? input.stores.map((s) => calculatedOf(s, input.currency))
      : quotationWeights(input);
  const all = weights.every((w) => w !== null && w > 0n);
  return { ...share(input, all ? weights : weights.map(() => null)), noQuote: [], quoted: null };
}
