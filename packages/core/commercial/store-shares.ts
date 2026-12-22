// D-44 (3), D-45 (1), Vlad 16 and 22 Dec — a client quotation, PO or invoice that covers several stores counts on each
// of them by its share, never whole on the store it was entered on. Used by the overview, the store's records and R27.
import { storeAmounts } from '../quotations/index.ts';
import type { CommercialRow } from './repository.ts';
import { batchRecordsRule } from './rules/batch-records.config.ts';
import { splitBatch, splitPo, type PoSplit } from './rules/po-split.ts';

type Ctx = Parameters<typeof storeAmounts.handle>[0];

export const eurCents = (eur: string | null) => (eur === null ? 0n : BigInt(eur.replace('.', '')));
export const eurOf = (c: bigint) => {
  const s = c.toString().padStart(3, '0');
  return `${s.slice(0, -2)}.${s.slice(-2)}`;
};

/** The split of one record over `siteIds` (the store it was entered on first); null for a record that is not split. */
export async function sharesOf(
  ctx: Ctx,
  r: Pick<CommercialRow, 'kind' | 'part' | 'amount' | 'currency' | 'eurAmount'>,
  siteIds: readonly string[],
): Promise<PoSplit | null> {
  if (r.amount === null || r.currency === null || r.eurAmount === null) return null;
  if (!(batchRecordsRule.kinds as readonly string[]).includes(r.kind)) return null;
  // One store carries its quotation or invoice whole; a PO is still compared with our quotation.
  if (siteIds.length === 1 && r.kind !== 'client_po') return null;
  const amounts = await storeAmounts.handle(ctx, { siteIds: [...siteIds], part: r.part });
  const input = {
    eurCents: eurCents(r.eurAmount),
    amount: r.amount,
    currency: r.currency,
    // In the order of siteIds, so the store it was entered on takes the rest of an equal split.
    stores: siteIds.flatMap((id) => amounts.filter((a) => a.siteId === id)),
  };
  return r.kind === 'client_po' ? splitPo(input) : splitBatch(r.kind, input);
}
