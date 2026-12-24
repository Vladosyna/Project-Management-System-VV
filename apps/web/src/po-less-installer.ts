// What a store's client PO leaves after its installer (E12, E13; first step of "margin per project"). Not a margin: OCS does
// not know what the devices, the freight and our own work cost. EUR, from the shares the two queries already give.
interface Cost {
  readonly siteId: string;
  readonly quotedEur: string | null;
  readonly invoicedEur: string | null;
}
interface Ordered {
  readonly siteId: string;
  readonly poCount: number;
  readonly poEur: string;
  readonly noFacts: boolean;
}
export interface Left {
  readonly po: string | null;
  readonly left: string | null;
}
const cents = (eur: string) => Math.round(Number(eur) * 100);
const eur = (c: number) => (c / 100).toFixed(2);

/** Null where a side is missing: a store without a PO, without a share of it, or without an installer's price. */
export function poLessInstaller(costs: readonly Cost[], ordered: readonly Ordered[]) {
  const poOf = new Map(ordered.filter((o) => o.poCount > 0 && !o.noFacts).map((o) => [o.siteId, o.poEur]));
  const stores = new Map<string, Left>();
  const total = { stores: 0, po: 0, installer: 0 };
  for (const c of costs) {
    const po = poOf.get(c.siteId) ?? null;
    const cost = c.invoicedEur ?? c.quotedEur;
    if (po !== null && cost !== null) {
      total.stores += 1;
      total.po += cents(po);
      total.installer += cents(cost);
    }
    stores.set(c.siteId, {
      po,
      left: po === null || cost === null ? null : eur(cents(po) - cents(cost)),
    });
  }
  return {
    stores,
    total: {
      stores: total.stores,
      po: eur(total.po),
      installer: eur(total.installer),
      left: eur(total.po - total.installer),
    },
  };
}
