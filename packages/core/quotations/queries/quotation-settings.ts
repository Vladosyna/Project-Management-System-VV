// quotations.settings.read — E15 AC1 (D-40): a client's active quotation settings per country and its active model
// prices, for the director's settings screen and the PM's draft. Replaced (archived) rows are not shown.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { activeSettingsOf } from '../repository.ts';

const day = (d: Date) => d.toISOString().slice(0, 10);

export const quotationSettings = defineQuery({
  name: 'quotations.settings.read',
  permission: quotationsPermissions.quotationSettings,
  input: z.object({ clientId: z.uuid() }),
  handle: async (ctx, i) => {
    const { configs, prices } = await activeSettingsOf(ctx.tx, i.clientId);
    return {
      configs: configs.map((c) => ({
        countryCode: c.countryCode,
        currency: c.currency,
        hourlyRate: c.hourlyRate,
        taxMode: c.taxMode,
        vatRate: c.vatRate,
        seller: c.seller as Record<string, string>,
        buyer: c.buyer as Record<string, string>,
        bank: c.bank as Record<string, string>,
        terms: c.terms as string[],
        numberPrefix: c.numberPrefix,
        savedOn: day(c.createdAt),
      })),
      prices: prices.map((p) => ({
        model: p.model,
        unitPrice: p.unitPrice,
        currency: p.currency,
        savedOn: day(p.createdAt),
      })),
    };
  },
});
