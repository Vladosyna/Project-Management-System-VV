// quotations.quotation.read — E15 AC3: one quotation as the client document shows it: number, date, seller, buyer, stores,
// lines, tax, total, terms and bank details. The settings are those it was drafted with, even if replaced since.
// `internal` holds the hours against the time standard (D-40): for staff, never part of the document.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { quotationRows, storesOfQuotations } from '../repository.ts';

const party = z.record(z.string(), z.string());
const stored = z.object({
  seller: party,
  buyer: party,
  bank: party,
  terms: z.array(z.string()),
  lines: z.array(
    z.object({
      kind: z.string(),
      label: z.string(),
      unitPrice: z.string(),
      units: z.number(),
      subtotal: z.string(),
    }),
  ),
});

export const quotationDocument = defineQuery({
  name: 'quotations.quotation.read',
  permission: quotationsPermissions.quotationDocument,
  input: z.object({ quotationId: z.uuid() }),
  handle: async (ctx, i) => {
    const [row] = await quotationRows(ctx.tx, { id: i.quotationId });
    if (!row) throw new NotFound('client_quotation', i.quotationId);
    const { quotation: q, config } = row;
    const doc = stored.parse({ ...config, lines: q.lines });
    const stores = await storesOfQuotations(ctx.tx, [q.id]);
    return {
      id: q.id,
      number: q.number,
      title: q.title,
      issueDate: q.issueDate,
      ...doc,
      stores: stores.map((s) => ({ projectId: s.projectId, name: s.name, cityName: s.cityName })),
      currency: q.currency,
      taxMode: q.taxMode,
      total: q.total,
      status: q.status,
      internal: {
        standardHours: Number(q.standardHours),
        quotedHours: Number(q.quotedHours),
        hoursReason: q.hoursReason,
      },
    };
  },
});
