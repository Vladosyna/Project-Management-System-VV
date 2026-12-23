// commercial.record.unlinkSite — P3 (D-44 (3)): take a store off a batch PO or invoice, with a reason. The link is
// archived, never deleted (SOP-DEL-02).
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { archiveLink, lockActiveRecord } from '../repository.ts';

export const unlinkSite = defineCommand({
  name: 'commercial.record.unlinkSite',
  permission: commercialPermissions.unlinkSite,
  input: z.object({ recordId: z.uuid(), siteId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `Take store ${i.siteId} off commercial record ${i.recordId}: ${i.reason}`,
  handle: async (ctx, i) => {
    // As linking: a person only — taking a store off changes R5, R13 and R14 just as much (review of #196).
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'commercial.record.unlinkSite (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const record = await lockActiveRecord(ctx.tx, i.recordId);
    if (!record) throw new NotFound('commercial_record', i.recordId);
    if ((await archiveLink(ctx.tx, record.id, i.siteId, ctx.now)) === 0)
      throw new NotFound('commercial_record_site_link', `${record.id}/${i.siteId}`);
    ctx.emit('commercial.record.siteUnlinked', { recordId: record.id, siteId: i.siteId }, record.clientId);
    return {
      result: { recordId: record.id, siteId: i.siteId },
      audit: {
        objectType: 'commercial_record',
        objectId: record.id,
        clientId: record.clientId,
        before: { linkedSite: i.siteId },
        after: { archivedAt: ctx.now, reason: i.reason },
      },
    };
  },
});
