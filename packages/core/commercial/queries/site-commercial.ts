// commercial.site.read — E13 AC1: a site's active commercial records, confirmed and proposed, money in the original
// currency and in EUR with the rate used; the part of the work (D-45) and, for a batch PO or invoice, the stores it
// covers (P3, D-44 (3)).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { eurOf, sharesOf } from '../store-shares.ts';
import { activeRecordsOfSite, linkedStoresOf, recordsLinkedTo, type CommercialRow } from '../repository.ts';

interface Store {
  siteId: string;
  projectId: string;
  name: string;
}
const view = (r: CommercialRow) => ({
  id: r.id,
  kind: r.kind,
  part: r.part,
  reference: r.reference,
  status: r.status,
  recordDate: r.recordDate,
  money:
    r.amount === null
      ? null
      : {
          amount: r.amount,
          currency: r.currency,
          eur: r.eurAmount,
          fxRate: r.fxRate,
          fxDate: r.fxDate,
          fxSource: r.fxSource,
        },
  sourceRef: r.sourceRef,
  proposedVia: r.proposedVia,
  confirmed: r.confirmedAt !== null,
});

export const siteCommercial = defineQuery({
  name: 'commercial.site.read',
  permission: commercialPermissions.siteCommercial,
  input: z.object({ siteId: z.uuid() }),
  // P3 (D-44 (3)): each record with its part and the further stores it covers; then the batch records entered on
  // another store that cover this one, with that store (linkedFrom).
  handle: async (ctx, i) => {
    const own = await activeRecordsOfSite(ctx.tx, i.siteId);
    const links = await linkedStoresOf(
      ctx.tx,
      own.map((r) => r.id),
    );
    const fromOthers = await recordsLinkedTo(ctx.tx, i.siteId);
    const otherLinks = await linkedStoresOf(
      ctx.tx,
      fromOthers.map((r) => r.record.id),
    );
    /**
     * This store's part of a record over several stores, in EUR (null without its
     * sensors and work, D-78); null for a record of one store or without money.
     */
    const shareHere = async (r: CommercialRow) => {
      const stores = [...links, ...otherLinks].filter((l) => l.recordId === r.id).map((l) => l.siteId);
      const out = stores.length > 0 ? await sharesOf(ctx, r, [...new Set([r.siteId, ...stores])]) : null;
      if (!out) return null;
      const c = out.shares.get(i.siteId);
      return { eur: c === undefined ? null : eurOf(c) };
    };
    const shares = new Map<string, Awaited<ReturnType<typeof shareHere>>>();
    for (const r of [...own, ...fromOthers.map((x) => x.record)]) shares.set(r.id, await shareHere(r));
    return [
      ...own.map((r) => ({
        ...view(r),
        share: shares.get(r.id) ?? null,
        linkedFrom: null as Store | null,
        linkedSites: links
          .filter((l) => l.recordId === r.id)
          .map(({ siteId, projectId, name }) => ({ siteId, projectId, name })),
      })),
      ...fromOthers.map(({ record, fromProjectId, fromName }) => ({
        ...view(record),
        share: shares.get(record.id) ?? null,
        linkedFrom: { siteId: record.siteId, projectId: fromProjectId, name: fromName },
        linkedSites: [] as Store[],
      })),
    ];
  },
});
