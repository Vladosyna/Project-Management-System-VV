// quotations.quotation.archive — E15 AC4: takes a wrong draft out of the list, with the reason in the audit log. Nothing
// is deleted (SOP-DEL-02 "never delete") and its number is not used again. A quotation the client has stays: a corrected
// one is a new quotation.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { archiveQuotationRow, lockQuotation } from '../repository.ts';

export const archiveQuotation = defineCommand({
  name: 'quotations.quotation.archive',
  permission: quotationsPermissions.archiveQuotation,
  input: z.object({ quotationId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `Archive quotation draft ${i.quotationId}`,
  handle: async (ctx, i) => {
    const q = await lockQuotation(ctx.tx, i.quotationId);
    if (!q) throw new NotFound('client_quotation', i.quotationId);
    if (q.status === 'sent') throw new Conflict('the client has this quotation; it stays on record');
    await archiveQuotationRow(ctx.tx, q.id, ctx.now);
    ctx.emit('quotations.quotation.archived', { quotationId: q.id, number: q.number }, q.clientId);
    return {
      result: { id: q.id, number: q.number },
      audit: {
        objectType: 'client_quotation',
        objectId: q.id,
        clientId: q.clientId,
        before: { status: q.status, archivedAt: null },
        after: { archivedAt: ctx.now, reason: i.reason },
      },
    };
  },
});
