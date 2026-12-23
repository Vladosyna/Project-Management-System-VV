// D-44 (3), D-45, D-78 (Vlad, 23 Dec) — a client quotation, PO or invoice over several stores, divided by the facts:
// each store's sensors and work, never equally.
// - The fact of a store is its calculated amount (devices × price list + hours × rate; own pricing first, D-62, D-63).
//   A PO or an invoice may also use our quotation issued for that store alone, when nothing can be calculated.
// - Every store has a fact in one currency: the document is divided in that proportion.
// - No amounts, but every store has sensors: divided by the work (hours; sensors for a hardware document).
// - Otherwise a store with a fact carries that amount, and a store without one has no share and is reported: a person
//   enters its sensors and hours. Nothing is guessed.
// Cents are exact: the rest of a full division goes to the largest share.

export interface SplitStore {
  readonly siteId: string;
  readonly calculated: { readonly amount: string; readonly currency: string } | null;
  /** Units of work when no price is known: hours, or sensors for a hardware document. */
  readonly work: number | null;
  readonly quotations: readonly {
    readonly number: string;
    readonly total: string;
    readonly currency: string;
    /** It also covers stores outside this document. */
    readonly wider: boolean;
  }[];
}

export interface DocumentSplit {
  /** EUR cents per store; a store without facts is absent. */
  readonly shares: Map<string, bigint>;
  /** Stores without sensors or work in OCS: no share. */
  readonly noFacts: readonly string[];
}

export interface SplitInput {
  readonly kind: string;
  readonly eurCents: bigint;
  readonly amount: string;
  readonly currency: string;
  readonly stores: readonly SplitStore[];
}

const cents = (v: string) => BigInt(Math.round(Number(v) * 100));

/** The store's fact in this currency, in cents; null without one. */
function factOf(input: SplitInput, s: SplitStore, currency: string): bigint | null {
  if (s.calculated?.currency === currency && Number(s.calculated.amount) > 0)
    return cents(s.calculated.amount);
  if (input.kind === 'client_quote') return null;
  const others = input.stores.filter((o) => o !== s).flatMap((o) => o.quotations.map((q) => q.number));
  const own = s.quotations.find((q) => q.currency === currency && !q.wider && !others.includes(q.number));
  return own && Number(own.total) > 0 ? cents(own.total) : null;
}

/** All of `total` by weight. */
function divide(stores: readonly SplitStore[], weights: readonly bigint[], total: bigint) {
  const sum = weights.reduce((a, w) => a + w, 0n);
  const parts = weights.map((w) => (total * w) / sum);
  const largest = weights.reduce((best, w, i) => (w > (weights[best] ?? 0n) ? i : best), 0);
  const rest = total - parts.reduce((a, p) => a + p, 0n);
  return new Map(stores.map((s, i) => [s.siteId, (parts[i] ?? 0n) + (i === largest ? rest : 0n)]));
}

export function splitDocument(input: SplitInput): DocumentSplit {
  const { stores, eurCents } = input;
  const only = stores[0];
  if (stores.length === 1 && only) return { shares: new Map([[only.siteId, eurCents]]), noFacts: [] };

  const currencies = new Set([input.currency, ...stores.flatMap((s) => s.calculated?.currency ?? [])]);
  for (const currency of currencies) {
    const facts = stores.flatMap((s) => factOf(input, s, currency) ?? []);
    if (facts.length === stores.length) return { shares: divide(stores, facts, eurCents), noFacts: [] };
  }
  const work = stores.flatMap((s) => (s.work ? BigInt(Math.round(s.work * 10)) : []));
  if (work.length === stores.length) return { shares: divide(stores, work, eurCents), noFacts: [] };

  const known = stores.filter((s) => factOf(input, s, input.currency) !== null);
  const facts = known.map((s) => factOf(input, s, input.currency) ?? 0n);
  const sum = facts.reduce((a, f) => a + f, 0n);
  const total = cents(input.amount);
  // The known stores never carry more than the document.
  const part = sum >= total || total === 0n ? eurCents : (eurCents * sum) / total;
  return {
    shares: known.length > 0 ? divide(known, facts, part) : new Map<string, bigint>(),
    noFacts: stores.filter((s) => !known.includes(s)).map((s) => s.siteId),
  };
}
