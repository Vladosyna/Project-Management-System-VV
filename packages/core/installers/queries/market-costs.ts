// installers.marketCosts.read — D-66 (3), (5): one market's installer quotes and invoices, and per store the quoted
// and invoiced share in EUR, the difference, the outcome and R42. Only confirmed documents count; AI proposals are
// listed apart. I2 (D-58): each store's planned date, and where quote and plan disagree. Internal only (partner names never reach a client, rule 5).
import { z } from 'zod';
import { documentShares, fmtCents, signedCents, toEurCents } from '../../commercial/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { legacyMarketDocuments, marketDocuments, marketSites } from '../repository.ts';
import { invoiceAboveQuote } from '../rules/invoice-above-quote.ts';
import { quotePlanGap } from '../rules/quote-plan.ts';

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
      for (const [siteId, c] of shares) into.set(siteId, (into.get(siteId) ?? 0n) + toEurCents(c, d.fxRate));
      if (d.kind === 'invoice') for (const s of mine) if (s.outcome) outcome.set(s.siteId, s.outcome);
    }
    // One-store quotes and invoices of installer jobs, in EUR as recorded (D-66, Vlad 19 Dec).
    const legacy = await legacyMarketDocuments(ctx.tx, i.clientId, i.countryCode);
    for (const q of legacy.quotes)
      quoted.set(q.siteId, (quoted.get(q.siteId) ?? 0n) + signedCents(q.eurAmount));
    for (const v of legacy.invoices) {
      invoiced.set(v.siteId, (invoiced.get(v.siteId) ?? 0n) + signedCents(v.eurAmount));
      const visit = v.jobStatus === 'done' ? 'done' : v.jobStatus === 'attended_not_ready' ? 'skipped' : null;
      if (visit && !outcome.has(v.siteId)) outcome.set(v.siteId, visit);
    }
    return {
      documents: [
        ...docs.map((d) => ({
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
          fromJob: false,
        })),
        ...[
          ...legacy.quotes.map((q) => ({ ...q, kind: 'quote' as const, status: null })),
          ...legacy.invoices.map((v) => ({ ...v, kind: 'invoice' as const })),
        ].map((d) => ({
          id: d.id,
          kind: d.kind,
          reference: d.reference,
          documentDate: d.documentDate,
          partnerId: d.partnerId,
          quoteId: null,
          amount: d.amount,
          currency: d.currency,
          eurAmount: d.eurAmount,
          status: d.status,
          confirmed: true,
          stores: 1,
          /** Recorded on the store's installer job before D-66; edited there. */
          fromJob: true,
        })),
      ],
      stores: stores
        .filter(
          (s) =>
            quoted.has(s.id) ||
            invoiced.has(s.id) ||
            (quoted.size > 0 && s.status === 'open' && s.plannedInstallationDate !== null),
        )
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
            plannedInstallationDate: s.plannedInstallationDate,
            planGap: quotePlanGap({
              quoted: q !== null,
              visited: inv !== null && outcome.get(s.id) !== 'skipped',
              planned: s.plannedInstallationDate !== null,
              status: s.status,
              marketQuoted: quoted.size > 0,
            }),
          };
        }),
    };
  },
});
