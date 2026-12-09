// commercial.portfolio.read — E13 overview (Vlad 26 Nov: "from the Commercial page drill into the project"): one row
// per site the actor may see, with confirmed PO and invoice totals in EUR, the latest DPIA status, the price-list
// price and the number of AI proposals waiting for a person. Proposals never count in the totals.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { sitesWithRecords } from '../repository.ts';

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
      const sum = (kind: string, status?: string) =>
        eurOf(
          confirmed
            .filter((r) => r.kind === kind && (status === undefined || r.status === status))
            .reduce((a, r) => a + cents(r.eurAmount), 0n),
        );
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
        poEur: sum('client_po'),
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
