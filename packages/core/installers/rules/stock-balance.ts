// D-59: the balance of an installer's stock ledger. Pure: sums the entries, decides nothing.
export interface StockEntry {
  readonly kind: string;
  readonly quantity: number;
}
export interface StockBalance {
  /** Received, used and adjusted. */
  readonly onHand: number;
  /** Sent to the installer, not received yet. */
  readonly inTransit: number;
}

export function onHand(entries: readonly StockEntry[]): StockBalance {
  const sum = (of: (kind: string) => boolean) =>
    entries.reduce((n, e) => (of(e.kind) ? n + e.quantity : n), 0);
  return { onHand: sum((k) => k !== 'in_transit'), inTransit: sum((k) => k === 'in_transit') };
}
