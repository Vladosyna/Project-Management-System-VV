// commercial.site.read — E13 AC1: a site's active commercial records, confirmed and proposed, money in the original
// currency and in EUR with the rate used; the part of the work (D-45) and, for a batch PO or invoice, the stores it
// covers (P3, D-44 (3)).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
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
    return [
      ...own.map((r) => ({
        ...view(r),
        linkedFrom: null as Store | null,
        linkedSites: links
          .filter((l) => l.recordId === r.id)
          .map(({ siteId, projectId, name }) => ({ siteId, projectId, name })),
      })),
      ...fromOthers.map(({ record, fromProjectId, fromName }) => ({
        ...view(record),
        linkedFrom: { siteId: record.siteId, projectId: fromProjectId, name: fromName },
        linkedSites: [] as Store[],
      })),
    ];
  },
});
