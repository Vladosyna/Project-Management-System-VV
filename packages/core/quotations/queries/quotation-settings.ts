// quotations.settings.read — E15 AC1 (D-40): a client's active quotation settings per country and its active model
// prices, for the director's settings screen and the PM's draft. Replaced (archived) rows are not shown. The jsonb
// parties and terms are parsed, so a malformed stored row is a clear error instead of a silent shape drift.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { activeSettingsOf } from '../repository.ts';

const day = (d: Date) => d.toISOString().slice(0, 10);
const party = z.record(z.string(), z.string());
const stored = z.object({ seller: party, buyer: party, bank: party, terms: z.array(z.string()) });

export const quotationSettings = defineQuery({
  name: 'quotations.settings.read',
  permission: quotationsPermissions.quotationSettings,
  input: z.object({ clientId: z.uuid() }),
  handle: async (ctx, i) => {
    const { configs, prices } = await activeSettingsOf(ctx.tx, i.clientId);
    return {
      configs: configs.map((c) => {
        const json = stored.safeParse(c);
        if (!json.success) {
          const at = json.error.issues.map((e) => e.path.join('.')).join(', ');
          throw new Error(`stored quotation settings for ${c.countryCode} are malformed: ${at}`);
        }
        return {
          countryCode: c.countryCode,
          currency: c.currency,
          hourlyRate: c.hourlyRate,
          taxMode: c.taxMode,
          vatRate: c.vatRate,
          ...json.data,
          numberPrefix: c.numberPrefix,
          // D-63: the client's time standard.
          hoursPerSensorPartial: c.hoursPerSensorPartial,
          hoursPerSensorFull: c.hoursPerSensorFull,
          hoursPerStore: c.hoursPerStore,
          countedModels: c.countedModels,
          savedOn: day(c.createdAt),
        };
      }),
      prices: prices.map((p) => ({
        model: p.model,
        unitPrice: p.unitPrice,
        currency: p.currency,
        savedOn: day(p.createdAt),
      })),
    };
  },
});
