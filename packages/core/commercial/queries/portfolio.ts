// commercial.portfolio.read — E13 overview (Vlad 26 Nov: "from the Commercial page drill into the project"): one row
// per site the actor may see, with confirmed PO and invoice totals in EUR, the latest DPIA status, the price-list
// price and the number of AI proposals waiting for a person. Proposals never count in the totals.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { storeAmounts } from '../../quotations/index.ts';
import { sitesWithRecords } from '../repository.ts';
import { splitPo } from '../rules/po-split.ts';

const cents = (eur: string | null) => (eur === null ? 0n : BigInt(eur.replace('.', '')));
const eurOf = (c: bigint) => {
  const s = c.toString().padStart(3, '0');
  return `${s.slice(0, -2)}.${s.slice(-2)}`;
};

export const portfolio = defineQuery({
  name: 'commercial.portfolio.read',
  permission: commercialPermissions.portfolio,
  input: z.object({}),
  handle: async (ctx) => {
    const { sites, records, countries, links } = await sitesWithRecords(ctx.tx);
    // D-44 (3), Vlad 16 Dec: a confirmed PO is split over its stores by our quotation per store. A store without our
    // quotation gets no share and is reported; a PO no store can carry stays on the store it was entered on. A PO
    // whose quotations add up to another amount is reported on the store it was entered on.
    const visible = new Set(sites.map((s) => s.id));
    const shares = new Map<string, bigint>();
    const split = new Set<string>();
    const noQuote = new Set<string>();
    const mismatch = new Map<string, { po: string; quoted: string; currency: string }[]>();
    for (const po of records) {
      if (po.kind !== 'client_po' || po.confirmedAt === null) continue;
      const siteIds = [
        ...new Set([po.siteId, ...links.filter((l) => l.recordId === po.id).map((l) => l.siteId)]),
      ];
      if (po.currency === null || po.amount === null || !siteIds.every((id) => visible.has(id))) continue;
      const out = splitPo({
        eurCents: cents(po.eurAmount),
        amount: po.amount,
        currency: po.currency,
        stores: await storeAmounts.handle(ctx, { siteIds, part: po.part }),
      });
      for (const id of out.noQuote) noQuote.add(id);
      if (out.quoted !== null)
        mismatch.set(po.siteId, [
          ...(mismatch.get(po.siteId) ?? []),
          { po: po.amount, quoted: out.quoted, currency: po.currency },
        ]);
      if (out.shares.size === 0) continue;
      split.add(po.id);
      for (const [id, c] of out.shares) shares.set(id, (shares.get(id) ?? 0n) + c);
    }
    const countryStatus = (s: (typeof sites)[number], kind: 'dpia' | 'lpa') =>
      countries.find((c) => c.clientId === s.clientId && c.countryCode === s.countryCode && c.kind === kind)
        ?.status ?? null;
    return sites.map((s) => {
      const mine = records.filter((r) => r.siteId === s.id);
      const confirmed = mine.filter((r) => r.confirmedAt !== null);
      // D-44 (3): a confirmed batch PO entered on another store also covers this one. It counts here, but its amount
      // stays on the store it was entered on, so totals across stores are not doubled.
      const covered = (kind: string) =>
        records.filter(
          (r) =>
            r.kind === kind &&
            r.confirmedAt !== null &&
            r.siteId !== s.id &&
            links.some((l) => l.recordId === r.id && l.siteId === s.id),
        ).length;
      const total = (kind: string, status?: string) =>
        confirmed
          .filter((r) => r.kind === kind && (status === undefined || r.status === status) && !split.has(r.id))
          .reduce((a, r) => a + cents(r.eurAmount), 0n);
      const sum = (kind: string, status?: string) => eurOf(total(kind, status));
      const dpia = confirmed
        .filter((r) => r.kind === 'dpia')
        .sort((a, b) => b.recordDate.localeCompare(a.recordDate))[0];
      const price = confirmed
        .filter((r) => r.kind === 'price_list')
        .sort((a, b) => b.recordDate.localeCompare(a.recordDate))[0];
      return {
        siteId: s.id,
        projectId: s.projectId,
        /** D-68: quotations issued to the client; a batch amount stays on the store it was entered on. */
        quoteCount: confirmed.filter((r) => r.kind === 'client_quote').length + covered('client_quote'),
        quoteEur: sum('client_quote'),
        poCount: confirmed.filter((r) => r.kind === 'client_po').length + covered('client_po'),
        poEur: eurOf(total('client_po') + (shares.get(s.id) ?? 0n)),
        /** A PO covers this store, but we have no quotation for it: it gets no share of the PO. */
        poNoQuote: noQuote.has(s.id),
        /** POs entered here whose amount differs from our quotations for their stores. */
        poMismatch: mismatch.get(s.id) ?? [],
        invoicedEur: sum('client_invoice'),
        paidEur: sum('client_invoice', 'paid'),
        // D-62: a store without its own DPIA shows its country's DPIA status.
        dpia: dpia?.status ?? countryStatus(s, 'dpia'),
        // Vlad, 9 Dec: LPA is only ever a country record (D-45).
        lpa: countryStatus(s, 'lpa'),
        priceEur: price?.eurAmount ?? null,
        proposals: mine.length - confirmed.length,
      };
    });
  },
});
