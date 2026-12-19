// installers.marketCosts.read — D-66 (3), (5): one market's installer quotes and invoices, and per store the quoted
// and invoiced share in EUR, the difference, the outcome and R42. Only confirmed documents count; AI proposals are
// listed apart. Internal only (partner names never reach a client, rule 5).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { marketDocuments, marketSites } from '../repository.ts';
import { documentShares, fmtCents } from '../rules/document-share.ts';
import { invoiceAboveQuote } from '../rules/invoice-above-quote.ts';

/** Cents in the document currency → EUR cents at its rate (6 decimals), rounded half away from zero. */
const eurCents = (c: bigint, rate: string) => {
  const [w = '0', f = ''] = rate.split('.');
  const micro = c * BigInt(w + f.padEnd(6, '0').slice(0, 6));
  const half = micro < 0n ? -500_000n : 500_000n;
  return (micro + half) / 1_000_000n;
};

export const marketCosts = defineQuery({
  name: 'installers.marketCosts.read',
  permission: installersPermissions.marketCosts,
  input: z.object({ clientId: z.uuid(), countryCode: z.string().regex(/^[A-Z]{2}$/) }),
  handle: async (ctx, i) => {
    const { docs, sites, lines } = await marketDocuments(ctx.tx, i.clientId, i.countryCode);
    const stores = await marketSites(ctx.tx, i.clientId, i.countryCode);
    const quoted = new Map<string, bigint>();
    const invoiced = new Map<string, bigint>();
    const outcome = new Map<string, string>();
    for (const d of docs) {
      if (d.confirmedAt === null) continue;
      const mine = sites.filter((s) => s.documentId === d.id);
      const shares = documentShares(
        mine.map((s) => s.siteId),
        lines.filter((l) => l.documentId === d.id),
      );
      const into = d.kind === 'quote' ? quoted : invoiced;
      for (const [siteId, c] of shares) into.set(siteId, (into.get(siteId) ?? 0n) + eurCents(c, d.fxRate));
      if (d.kind === 'invoice') for (const s of mine) if (s.outcome) outcome.set(s.siteId, s.outcome);
    }
    return {
      documents: docs.map((d) => ({
        id: d.id,
        kind: d.kind,
        reference: d.reference,
        documentDate: d.documentDate,
        partnerId: d.partnerId,
        quoteId: d.quoteId,
        amount: d.amount,
        currency: d.currency,
        eurAmount: d.eurAmount,
        status: d.status,
        confirmed: d.confirmedAt !== null,
        stores: sites.filter((s) => s.documentId === d.id).length,
      })),
      stores: stores
        .filter((s) => quoted.has(s.id) || invoiced.has(s.id))
        .map((s) => {
          const q = quoted.get(s.id) ?? null;
          const inv = invoiced.get(s.id) ?? null;
          return {
            siteId: s.id,
            projectId: s.projectId,
            quotedEur: q === null ? null : fmtCents(q),
            invoicedEur: inv === null ? null : fmtCents(inv),
            differenceEur: inv === null ? null : fmtCents(inv - (q ?? 0n)),
            outcome: outcome.get(s.id) ?? null,
            /** R42 (D-66 (3)). */
            aboveQuote: inv !== null && invoiceAboveQuote({ quotedCents: q, invoicedCents: inv }),
          };
        }),
    };
  },
});
