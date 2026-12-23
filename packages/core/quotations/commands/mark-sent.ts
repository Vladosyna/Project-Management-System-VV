// quotations.quotation.markSent — D-40, E15 AC4: a person records that they sent the quotation to the client outside
// OCS. OCS never sends (CLAUDE.md §3 rule 4); an AI agent may not record it.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { lockQuotation, markQuotationSent } from '../repository.ts';

export const markSent = defineCommand({
  name: 'quotations.quotation.markSent',
  permission: quotationsPermissions.markSent,
  input: z.object({ quotationId: z.uuid() }),
  describe: (i) => `Record quotation ${i.quotationId} as sent by a person`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'quotations.quotation.markSent (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const q = await lockQuotation(ctx.tx, i.quotationId);
    if (!q) throw new NotFound('client_quotation', i.quotationId);
    if (q.status === 'sent') throw new Conflict('already recorded as sent');
    await markQuotationSent(ctx.tx, q.id, ctx.actor.id, ctx.now);
    return {
      result: { id: q.id, status: 'sent' as const },
      audit: {
        objectType: 'client_quotation',
        objectId: q.id,
        clientId: q.clientId,
        before: { status: q.status },
        after: { status: 'sent', sentBy: ctx.actor.id, sentAt: ctx.now },
      },
    };
  },
});
