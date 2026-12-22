// quotations.list.read — E15 AC2/AC4: the client quotations drafted in OCS, newest first, with their stores and, once a
// person sent one, who recorded it and when. Internal only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { quotationRows, storesOfQuotations } from '../repository.ts';

export const quotationList = defineQuery({
  name: 'quotations.list.read',
  permission: quotationsPermissions.quotationList,
  input: z.object({ clientId: z.uuid().optional() }),
  handle: async (ctx, i) => {
    const rows = await quotationRows(ctx.tx, i.clientId === undefined ? {} : { clientId: i.clientId });
    const stores = await storesOfQuotations(
      ctx.tx,
      rows.map((r) => r.quotation.id),
    );
    return rows.map(({ quotation: q, config }) => ({
      id: q.id,
      clientId: q.clientId,
      countryCode: config.countryCode,
      number: q.number,
      title: q.title,
      issueDate: q.issueDate,
      total: q.total,
      currency: q.currency,
      status: q.status,
      sentBy: q.sentBy,
      sentOn: q.sentAt ? q.sentAt.toISOString().slice(0, 10) : null,
      stores: stores.filter((s) => s.quotationId === q.id).map((s) => s.projectId),
    }));
  },
});
