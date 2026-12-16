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
    // D-44 (3), Vlad 16 Dec: a confirmed batch PO is split over its stores by our amount per store. A PO that cannot be
    // split stays whole on the store it was entered on, marked, so totals across stores are never doubled.
    const visible = new Set(sites.map((s) => s.id));
    const shares = new Map<string, bigint>();
    const split = new Set<string>();
    const unsplit = new Set<string>();
    for (const po of records) {
      if (po.kind !== 'client_po' || po.confirmedAt === null) continue;
      const covered = links
        .filter((l) => l.recordId === po.id && l.siteId !== po.siteId)
        .map((l) => l.siteId);
      if (covered.length === 0) continue;
      const siteIds = [po.siteId, ...new Set(covered)];
      const parts =
        po.currency === null || !siteIds.every((id) => visible.has(id))
          ? null
          : splitPo({
              eurCents: cents(po.eurAmount),
              currency: po.currency,
              stores: await storeAmounts.handle(ctx, { siteIds, part: po.part }),
            });
      if (parts === null) {
        unsplit.add(po.siteId);
        continue;
      }
      split.add(po.id);
      for (const [id, c] of parts) shares.set(id, (shares.get(id) ?? 0n) + c);
    }
    const countryStatus = (s: (typeof sites)[number], kind: 'dpia' | 'lpa') =>
      countries.find((c) => c.clientId === s.clientId && c.countryCode === s.countryCode && c.kind === kind)
        ?.status ?? null;
    return sites.map((s) => {
      const mine = records.filter((r) => r.siteId === s.id);
      const confirmed = mine.filter((r) => r.confirmedAt !== null);
      // D-44 (3): a confirmed batch PO entered on another store also covers this one. It counts here, but its amount
      // stays on the store it was entered on, so totals across stores are not doubled.
      const coveredPos = records.filter(
        (r) =>
          r.kind === 'client_po' &&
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
        poCount: confirmed.filter((r) => r.kind === 'client_po').length + coveredPos,
        poEur: eurOf(total('client_po') + (shares.get(s.id) ?? 0n)),
        /** A batch PO entered on this store could not be split (a store without our amount in the PO currency). */
        poUnsplit: unsplit.has(s.id),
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
