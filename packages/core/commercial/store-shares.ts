// D-44 (3), D-45 (1), Vlad 16 and 22 Dec — a client quotation, PO or invoice that covers several stores counts on each
// of them by its share (its sensors and work, D-78), never whole on the store it was entered on. Used by the overview, the store's records and R27.
import { poOverrun, storeAmounts } from '../quotations/index.ts';
import type { CommercialRow } from './repository.ts';
import { batchRecordsRule } from './rules/batch-records.config.ts';
import { splitDocument, type DocumentSplit } from './rules/split-document.ts';

type Ctx = Parameters<typeof storeAmounts.handle>[0];

export const eurCents = (eur: string | null) => (eur === null ? 0n : BigInt(eur.replace('.', '')));
export const eurOf = (c: bigint) => {
  const s = c.toString().padStart(3, '0');
  return `${s.slice(0, -2)}.${s.slice(-2)}`;
};

export interface RecordSplit extends DocumentSplit {
  /** D-62, D-78: a PO below our amounts for its stores: the higher of the two; null when the PO covers them. */
  readonly over: string | null;
}

/** The split of one record over `siteIds`; null for a record without money or of a kind that is not split. */
export async function sharesOf(
  ctx: Ctx,
  r: Pick<CommercialRow, 'kind' | 'part' | 'amount' | 'currency' | 'eurAmount'>,
  siteIds: readonly string[],
): Promise<RecordSplit | null> {
  if (r.amount === null || r.currency === null || r.eurAmount === null) return null;
  if (!(batchRecordsRule.kinds as readonly string[]).includes(r.kind)) return null;
  // One store carries its quotation or invoice whole; a PO is still compared with our amounts.
  if (siteIds.length === 1 && r.kind !== 'client_po') return null;
  const stores = await storeAmounts.handle(ctx, { siteIds: [...siteIds], part: r.part });
  const { amount, currency } = r;
  const split = splitDocument({ kind: r.kind, eurCents: eurCents(r.eurAmount), amount, currency, stores });
  if (r.kind !== 'client_po') return { ...split, over: null };
  const { over, calculated, quoted } = poOverrun({ poAmount: amount, currency, stores });
  const highest = [calculated, quoted].filter((v) => v !== null).sort((a, b) => Number(b) - Number(a))[0];
  return { ...split, over: over ? (highest ?? null) : null };
}
