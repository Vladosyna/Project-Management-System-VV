// commercial.gaps.read — the hourly alert run (domain/rules.md, D-34 N2): every active site with its commercial gaps.
// R14 installed without a confirmed client PO (R46: the PO an approved letter promised is late); R25 a confirmed installer invoice without one; R24 installed without an
// approved DPIA; R26 no owner (no PM); R5 accepted 5 working days ago or more without a confirmed client invoice
// (project country's calendar); R27 approved installer cost above the client price (EUR); R13 overlapping open client
// POs (same part of the work, D-45); R41 input: confirmed client POs with their stores (D-62); R40 a confirmed PO without the country's LPA (per-country clients, D-45). R24
// accepts the country DPIA for those clients. Only confirmed records count: an AI proposal is not yet a fact. The
// system actor only.
import { z } from 'zod';
import { calendarOfCountry, localDateIn } from '../../calendar/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { activeLeaverIds, commercialGaps, directorIds, installerQuoteDocuments } from '../repository.ts';
import { invoiceOverdue } from '../rules/invoice-ready.ts';
import { eurOf, sharesOf } from '../store-shares.ts';
import { documentShares, fmtCents, toEurCents } from '../rules/document-share.ts';
import { invoiceReadyRule } from '../rules/invoice-ready.config.ts';
import { negativeMargin } from '../rules/negative-margin.ts';
import { poGap } from '../rules/po-exception.ts';
import { poWithoutLpa } from '../rules/po-without-lpa.ts';
import { inTwoPos } from '../rules/site-in-two-pos.ts';

/** D-45 (1): the record kinds that may cover a batch of stores. */
const BATCH_KINDS = new Set(['client_po', 'client_invoice']);

export const gaps = defineQuery({
  name: 'commercial.gaps.read',
  permission: commercialPermissions.gaps,
  input: z.object({}),
  handle: async (ctx) => {
    const {
      sites,
      installed,
      acceptedOn,
      records,
      links,
      approvedCosts,
      invoiced,
      countryApproved,
      letters,
    } = await commercialGaps(ctx.tx, invoiceReadyRule.afterStep);
    const leavers = await activeLeaverIds(ctx.tx);
    /**
     * D-45 (1): a client PO or client invoice also covers the stores linked to it (a batch), for R13, R14, R25 and R5.
     * A DPIA is never spread through links: it is per store or, for clients that agree it per country, per country
     * (D-45 (3)).
     * R27 takes each store's share of a batch (below), never the whole amount.
     */
    const covering = [
      ...records,
      ...links.flatMap((l) =>
        records
          .filter((r) => r.id === l.recordId && BATCH_KINDS.has(r.kind))
          .map((r) => ({ ...r, siteId: l.siteId })),
      ),
    ];
    const has = (siteId: string, kind: string, status?: string) =>
      covering.some(
        (r) => r.siteId === siteId && r.kind === kind && (status === undefined || r.status === status),
      );
    const today = localDateIn(ctx.now, 'UTC');
    /** D-62: the client's approved country DPIA / LPA covers every store there, whatever the scope setting. */
    const inCountry = (s: (typeof sites)[number], kind: 'dpia' | 'lpa') =>
      countryApproved.has(`${s.clientId}:${s.countryCode}:${kind}`);
    // R27 (Vlad, 22 Dec): the client price and the installer cost of a store are its shares of the documents that cover
    // several stores (D-44 (3), D-66 (2)). A PO with an archived store stays on the store it was entered on.
    const isActive = new Set(sites.map((s) => s.id));
    const prices: { siteId: string; kind: string; eurAmount: string | null }[] = [];
    for (const r of records) {
      const siteIds = [
        ...new Set([r.siteId, ...links.filter((l) => l.recordId === r.id).map((l) => l.siteId)]),
      ];
      const out =
        siteIds.length > 1 && r.kind === 'client_po' && siteIds.every((id) => isActive.has(id))
          ? await sharesOf(ctx, r, siteIds)
          : null;
      if (out === null) prices.push(r);
      else for (const [siteId, c] of out.shares) prices.push({ siteId, kind: r.kind, eurAmount: eurOf(c) });
    }
    const costs = [
      ...approvedCosts,
      ...(await installerQuoteDocuments(ctx.tx)).flatMap((d) =>
        [...documentShares(d.siteIds, d.lines)].map(([siteId, c]) => ({
          siteId,
          eurAmount: fmtCents(toEurCents(c, d.fxRate)),
        })),
      ),
    ];
    const rows = sites.map((s) => ({
      siteId: s.id,
      projectId: s.projectId,
      // R14, or R46 once the PO promised by an approved letter of commitment is late (I3).
      ...poGap({
        installed: installed.has(s.id),
        hasPo: has(s.id, 'client_po'),
        exception: letters.get(s.id),
        today,
      }),
      r25: invoiced.has(s.id) && !has(s.id, 'client_po'),
      r24: installed.has(s.id) && !has(s.id, 'dpia', 'approved') && !inCountry(s, 'dpia'),
      r40: poWithoutLpa({
        complianceScope: s.complianceScope,
        hasConfirmedPo: has(s.id, 'client_po'),
        countryLpaApproved: inCountry(s, 'lpa'),
      }),
      // R26 (D-34 C8): no PM, or the PM is flagged as leaving.
      r26: s.pmId === null || leavers.has(s.pmId),
      r5: invoiceOverdue({
        acceptedOn: acceptedOn.get(s.id) ?? null,
        today,
        hasInvoice: has(s.id, invoiceReadyRule.clearedBy),
        calendar: calendarOfCountry(s.countryCode),
      }),
      r13: inTwoPos(covering.filter((r) => r.siteId === s.id)),
      r27: negativeMargin({
        approvedCostsEur: costs.filter((c) => c.siteId === s.id).map((c) => c.eurAmount),
        clientPrices: prices.filter((r) => r.siteId === s.id),
      }),
    }));
    /**
     * R41 (D-62): each confirmed client PO with an amount and the stores it covers (its own and the linked ones), for
     * the alert run to compare with the stores' calculated and quoted amounts (quotations module).
     */
    const active = new Map(sites.map((s) => [s.id, s.projectId]));
    const pos = records
      .filter(
        (r) => r.kind === 'client_po' && r.amount !== null && r.currency !== null && active.has(r.siteId),
      )
      .map((r) => ({
        recordId: r.id,
        siteId: r.siteId,
        projectId: active.get(r.siteId) ?? '',
        part: r.part,
        amount: r.amount ?? '0',
        currency: r.currency ?? '',
        siteIds: [r.siteId, ...links.filter((l) => l.recordId === r.id).map((l) => l.siteId)],
      }));
    /** R26 has no PM to own it: the Delivery Directors get it. */
    return { sites: rows, directors: await directorIds(ctx.tx), pos };
  },
});
