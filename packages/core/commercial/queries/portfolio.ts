// commercial.portfolio.read — E13 overview (Vlad 26 Nov: "from the Commercial page drill into the project"): one row
// per site the actor may see, with confirmed PO and invoice totals in EUR, the latest DPIA status, the price-list
// price and the number of AI proposals waiting for a person. Proposals never count in the totals.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { sitesWithRecords } from '../repository.ts';
import { eurCents, eurOf, sharesOf } from '../store-shares.ts';

export const portfolio = defineQuery({
  name: 'commercial.portfolio.read',
  permission: commercialPermissions.portfolio,
  input: z.object({}),
  handle: async (ctx) => {
    const { sites, records, countries, links } = await sitesWithRecords(ctx.tx);
    // D-44 (3), Vlad 16 and 22 Dec: a confirmed quotation, PO or invoice counts on each of its stores by its share. A
    // PO's store without our quotation is reported; so is a PO whose quotations add up to another amount, on the store
    // it was entered on. A record with an archived store stays on the store it was entered on.
    const visible = new Set(sites.map((s) => s.id));
    const amounts = new Map<string, bigint>();
    const add = (siteId: string, r: { kind: string; status: string }, c: bigint) => {
      for (const key of [`${siteId}:${r.kind}`, `${siteId}:${r.kind}:${r.status}`])
        amounts.set(key, (amounts.get(key) ?? 0n) + c);
    };
    const noQuote = new Set<string>();
    const mismatch = new Map<string, { po: string; quoted: string; currency: string }[]>();
    for (const r of records) {
      if (r.confirmedAt === null) continue;
      const siteIds = [
        ...new Set([r.siteId, ...links.filter((l) => l.recordId === r.id).map((l) => l.siteId)]),
      ];
      const out = siteIds.every((id) => visible.has(id)) ? await sharesOf(ctx, r, siteIds) : null;
      for (const [id, c] of out?.shares ?? [[r.siteId, eurCents(r.eurAmount)] as const]) add(id, r, c);
      for (const id of out?.noQuote ?? []) noQuote.add(id);
      if (out && out.quoted !== null)
        mismatch.set(r.siteId, [
          ...(mismatch.get(r.siteId) ?? []),
          { po: r.amount ?? '', quoted: out.quoted, currency: r.currency ?? '' },
        ]);
    }
    const countryStatus = (s: (typeof sites)[number], kind: 'dpia' | 'lpa') =>
      countries.find((c) => c.clientId === s.clientId && c.countryCode === s.countryCode && c.kind === kind)
        ?.status ?? null;
    return sites.map((s) => {
      const mine = records.filter((r) => r.siteId === s.id);
      const confirmed = mine.filter((r) => r.confirmedAt !== null);
      // D-44 (3): a confirmed batch PO entered on another store also covers this one: it counts
      // here, with this store's share of the amount.
      const covered = (kind: string) =>
        records.filter(
          (r) =>
            r.kind === kind &&
            r.confirmedAt !== null &&
            r.siteId !== s.id &&
            links.some((l) => l.recordId === r.id && l.siteId === s.id),
        ).length;
      const sum = (key: string) => eurOf(amounts.get(`${s.id}:${key}`) ?? 0n);
      const dpia = confirmed
        .filter((r) => r.kind === 'dpia')
        .sort((a, b) => b.recordDate.localeCompare(a.recordDate))[0];
      const price = confirmed
        .filter((r) => r.kind === 'price_list')
        .sort((a, b) => b.recordDate.localeCompare(a.recordDate))[0];
      return {
        siteId: s.id,
        projectId: s.projectId,
        /** D-68: quotations issued to the client; of a batch, this store's share. */
        quoteCount: confirmed.filter((r) => r.kind === 'client_quote').length + covered('client_quote'),
        quoteEur: sum('client_quote'),
        poCount: confirmed.filter((r) => r.kind === 'client_po').length + covered('client_po'),
        poEur: sum('client_po'),
        /** A PO covers this store, but we have no quotation for it: it gets no share of the PO. */
        poNoQuote: noQuote.has(s.id),
        /** POs entered here whose amount differs from our quotations for their stores. */
        poMismatch: mismatch.get(s.id) ?? [],
        invoicedEur: sum('client_invoice'),
        paidEur: sum('client_invoice:paid'),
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
